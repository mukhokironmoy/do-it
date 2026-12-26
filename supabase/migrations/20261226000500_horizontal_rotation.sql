alter table private.plans add column generated boolean not null default false;
alter table private.assignments add column category uuid;

-- Queue edits and completion/Undo invalidate any in-flight calculation too.
create function private.invalidate_planning() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(new.owner_id,old.owner_id)::text,0));
  insert into private.planner_settings(owner_id,revision) values(coalesce(new.owner_id,old.owner_id),1)
    on conflict(owner_id) do update set revision=private.planner_settings.revision+1;
  return null;
end $$;
create trigger invalidate_planning after insert or update or delete on private.items
  for each row execute function private.invalidate_planning();
revoke all on function private.invalidate_planning() from public,anon,authenticated;

-- This boundary is callable only by the Edge Function's server credential.
-- Owner identity must come from its verified user session, never the request body.
create function public.rotation(actor uuid, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p private.plans%rowtype; today date; selection jsonb;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  select (current_timestamp at time zone timezone)::date into today from private.owner where id=actor;
  select * into p from private.plans where owner_id=actor and local_date=today;
  if p.id is null then return null; end if;
  if input->>'action'='commit' then
    if p.generated then return 'true'; end if;
    if (input->>'revision')::bigint is distinct from (select revision from private.planner_settings where owner_id=actor) then return 'false'; end if;
    for selection in select value from jsonb_array_elements(input->'selections') loop
      insert into private.assignments(owner_id,plan_id,task_id,source_list,origin,original_sequence,charged_block,block_id,category)
      values(actor,p.id,(selection->>'task_id')::uuid,(selection->>'source_list')::uuid,'automatic',
        (selection->>'original_sequence')::bigint,(selection->>'charged_block')::uuid,(selection->>'charged_block')::uuid,(selection->>'category')::uuid);
    end loop;
    update private.plans set generated=true where owner_id=actor and id=p.id;
    update private.planner_settings set revision=revision+1 where owner_id=actor;
    return 'true';
  end if;
  return jsonb_build_object('revision',(select revision from private.planner_settings where owner_id=actor),
    'generated',p.generated,'plan',to_jsonb(p)-'owner_id',
    'lists',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'category',m.category) order by i.position),'[]')
      from private.items i join private.list_categories m on m.owner_id=i.owner_id and m.list_id=i.id where i.owner_id=actor and i.kind='regular'),
    'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'parent_id',i.parent_id) order by i.position),'[]') from private.items i
      where i.owner_id=actor and i.kind='ordinary' and i.completion_id is null
      and not exists(select from private.assignments a where a.owner_id=actor and a.plan_id=p.id and a.task_id=i.id)),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('category',a.category,'source_list',a.source_list,
      'completed',exists(select from private.completions c where c.owner_id=actor and c.assignment_id=a.id and not c.reversed),
      'local_date',d.local_date,'original_sequence',a.original_sequence) order by d.local_date desc,a.original_sequence),'[]')
      from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
      where a.owner_id=actor and a.origin='automatic' and d.local_date<today));
end $$;
revoke all on function public.rotation(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rotation(uuid,jsonb) to service_role;
