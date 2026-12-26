-- Position is an ordering key, independent of identity and edit revision.
-- Allocate fresh sequence values when rewriting a queue so capture still appends.
create function public.organize(input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); item private.items%rowtype;
  receipt private.task_requests%rowtype; destination uuid; anchor uuid;
  ordered uuid[]; sibling uuid; saved jsonb;
  request uuid := (input->>'request_id')::uuid;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  select * into receipt from private.task_requests where owner_id=actor and id=request;
  if found then
    if receipt.input <> input then raise exception 'Request already used'; end if;
    return receipt.result;
  end if;
  select * into item from private.items where owner_id=actor and id=(input->>'id')::uuid and completion_id is null;
  if not found then raise exception 'Item unavailable'; end if;
  if item.revision is distinct from (input->>'revision')::bigint then raise exception 'Conflict: reload workspace' using errcode='40001'; end if;
  if input ? 'title' then
    if item.kind='ordinary' or input->>'title' is null then raise exception 'Invalid rename'; end if;
    update private.items set title=btrim(input->>'title') where owner_id=actor and id=item.id;
  end if;
  if input ? 'parent' or input ? 'before' then
    destination := case when input ? 'parent' then (input->>'parent')::uuid else item.parent_id end;
    if item.kind='board' then
      if destination is not null then raise exception 'Invalid destination'; end if;
    elsif not exists(select from private.items where owner_id=actor and id=destination and kind=item.parent_kind) then
      raise exception 'Invalid destination';
    end if;
    anchor := (input->>'before')::uuid;
    if anchor is not null and not exists(select from private.items where owner_id=actor and id=anchor and id<>item.id and kind=item.kind and parent_id is not distinct from destination and completion_id is null) then
      raise exception 'Invalid position';
    end if;
    select coalesce(array_agg(id order by position),'{}') into ordered from private.items
      where owner_id=actor and parent_id is not distinct from destination and kind=item.kind and id<>item.id and completion_id is null;
    update private.items set parent_id=destination where owner_id=actor and id=item.id;
    if anchor is null then ordered := array_append(ordered,item.id);
    else ordered := ordered[1:array_position(ordered,anchor)-1] || array[item.id] || ordered[array_position(ordered,anchor):]; end if;
    foreach sibling in array ordered loop
      update private.items set position=DEFAULT,
        revision=revision+case when id<>item.id then 1 else 0 end where owner_id=actor and id=sibling;
    end loop;
  end if;
  update private.items set revision=revision+1 where owner_id=actor and id=item.id;
  saved := public.workspace();
  insert into private.task_requests values(actor,request,input,saved);
  return saved;
end $$;
revoke all on function public.organize(jsonb) from public,anon;
grant execute on function public.organize(jsonb) to authenticated;

