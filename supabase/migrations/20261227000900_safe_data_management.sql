-- Confirmation is tied to a complete, owner-serialized workspace revision, not
-- merely the parent revision: adding a descendant changes the deletion impact.
create function public.manage_data(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); root private.items%rowtype;
  ids uuid[]; assignment_ids uuid[]; completion_ids uuid[];
  receipt private.task_requests%rowtype; saved jsonb; version bigint;
  request uuid:=(input->>'request_id')::uuid;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if input->>'action'='delete' then
    if request is null then raise exception 'Request required'; end if;
    select * into receipt from private.task_requests where owner_id=actor and id=request;
    if found then
      if receipt.input<>input then raise exception 'Request already used'; end if;
      return receipt.result;
    end if;
  elsif input->>'action' is distinct from 'preview' then raise exception 'Unknown data management action'; end if;
  select * into root from private.items where owner_id=actor and id=(input->>'id')::uuid;
  if not found then raise exception 'Item unavailable'; end if;
  with recursive descendants as (
    select id from private.items where owner_id=actor and id=root.id
    union all select i.id from private.items i join descendants d on i.parent_id=d.id where i.owner_id=actor
  ) select array_agg(id) into ids from descendants;
  -- Historical origin belongs to the original List/Board, even after a move.
  select coalesce(array_agg(id),'{}') into completion_ids from private.completions
    where owner_id=actor and (task_id=any(ids) or list_id=any(ids) or board_id=any(ids));
  select coalesce(array_agg(a.id),'{}') into assignment_ids from private.assignments a
    where a.owner_id=actor and (a.task_id=any(ids) or a.source_list=any(ids) or exists(
      select from private.completions c where c.owner_id=actor and c.id=any(completion_ids) and c.assignment_id=a.id));
  select coalesce((select revision from private.planner_settings where owner_id=actor),0) into version;
  saved:=jsonb_build_object('id',root.id,'revision',version,'title',root.title,'recurring',root.recurrence is not null,
    'lists',(select count(*) from private.items where owner_id=actor and id=any(ids) and kind='regular'),
    'tasks',(select count(*) from private.items where owner_id=actor and id=any(ids) and kind='ordinary'),
    'occurrences',(select count(*) from private.occurrences where owner_id=actor and task_id=any(ids)),
    'assignments',cardinality(assignment_ids),'completions',cardinality(completion_ids));
  if input->>'action'='preview' then return saved; end if;
  if not coalesce((input->>'confirmed')::boolean,false) then raise exception 'Confirm permanent deletion'; end if;
  if (input->>'revision')::bigint is distinct from version or input->'impact' is distinct from saved then
    raise exception 'Conflict: review deletion impact again' using errcode='40001';
  end if;

  -- Surviving Tasks retain completion status when only their origin history is
  -- deleted. Detach unrelated completions before removing historical assignments.
  update private.completions set assignment_id=null where owner_id=actor and assignment_id=any(assignment_ids) and not id=any(completion_ids);
  delete from private.completions where owner_id=actor and id=any(completion_ids);
  delete from private.assignments where owner_id=actor and id=any(assignment_ids);
  delete from private.occurrences where owner_id=actor and task_id=any(ids);
  delete from private.task_labels where owner_id=actor and task_id=any(ids);
  delete from private.list_categories where owner_id=actor and list_id=any(ids);
  update private.templates t set blocks=(select coalesce(jsonb_agg(
    b || jsonb_build_object(
      'list_order',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements_text(b->'list_order') v where not v::uuid=any(ids)),
      'excluded',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements_text(b->'excluded') v where not v::uuid=any(ids))
    ) order by ord),'[]') from jsonb_array_elements(t.blocks) with ordinality as entries(b,ord))
    where t.owner_id=actor;
  -- Saved plan snapshots remain historical facts. Rotation is derived from
  -- surviving assignments/completions and skips Lists no longer available.
  delete from private.items where owner_id=actor and id=any(ids);
  insert into private.task_requests values(actor,request,input,saved);
  return saved;
end $$;
revoke all on function public.manage_data(jsonb) from public,anon;
grant execute on function public.manage_data(jsonb) to authenticated;
