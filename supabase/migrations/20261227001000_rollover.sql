-- Dates are facts in the owner's timezone; recovery never creates gap plans.
alter table private.items add column mandatory_since date;
alter table private.occurrences add column missed boolean not null default false;
update private.items i set mandatory_since=coalesce(
  (select min(o.local_date) from private.occurrences o where o.owner_id=i.owner_id and o.task_id=i.id),
  (select (current_timestamp at time zone timezone)::date from private.owner where id=i.owner_id))
where recurrence='mandatory';

create function private.expire_mandatory(actor uuid, task uuid, since date, today date) returns void
language plpgsql set search_path='' as $$
begin
  insert into private.occurrences(owner_id,task_id,kind,local_date,checklist,missed)
    select actor,task,'mandatory',d::date,
      (select coalesce(jsonb_agg(e || '{"checked":false}'::jsonb),'[]') from private.items i,
        lateral jsonb_array_elements(i.checklist) e where i.owner_id=actor and i.id=task),true
    from generate_series(since::timestamp,(today-1)::timestamp,interval '1 day') d
    on conflict do nothing;
  update private.occurrences o set missed=true where o.owner_id=actor and o.task_id=task
    and o.kind='mandatory' and o.local_date<today and not o.skipped and not o.missed
    and not exists(select from private.completions c where c.owner_id=actor and c.occurrence_id=o.id and not c.reversed);
end $$;

create function private.track_mandatory_dates() returns trigger
language plpgsql set search_path='' as $$
declare today date;
begin
  select (current_timestamp at time zone timezone)::date into today from private.owner where id=new.owner_id;
  if tg_op='UPDATE' and old.recurrence='mandatory' and new.recurrence is distinct from 'mandatory' then
    perform private.expire_mandatory(old.owner_id,old.id,old.mandatory_since,today);
  end if;
  if new.recurrence='mandatory' then
    if tg_op='INSERT' or old.recurrence is distinct from 'mandatory' then new.mandatory_since:=today; end if;
  else new.mandatory_since:=null; end if;
  return new;
end $$;
create trigger track_mandatory_dates before insert or update of recurrence on private.items
  for each row execute function private.track_mandatory_dates();

alter function public.planner(jsonb) rename to dated_planner;
revoke all on function public.dated_planner(jsonb) from public,anon,authenticated;
create function public.planner(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date; task record;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if input->>'action'='ensure' then
    select (current_timestamp at time zone timezone)::date into today from private.owner where id=actor;
    for task in select id,mandatory_since from private.items where owner_id=actor and recurrence='mandatory' loop
      perform private.expire_mandatory(actor,task.id,task.mandatory_since,today);
    end loop;
    if not exists(select from private.plans where owner_id=actor and local_date=today) then
      perform public.dated_planner(jsonb_build_object('action','ensure'));
      -- Invalidate calculations taken before midnight, even if today's plan
      -- has not reached the TypeScript allocation commit yet.
      update private.planner_settings set revision=revision+1 where owner_id=actor;
    end if;
  end if;
  return public.dated_planner(input);
end $$;
revoke all on function public.planner(jsonb) from public,anon;
grant execute on function public.planner(jsonb) to authenticated;

alter function public.task_details(jsonb) rename to unexpired_task_details;
revoke all on function public.unexpired_task_details(jsonb) from public,anon,authenticated;
create function public.task_details(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved jsonb;
begin
  saved:=public.unexpired_task_details(input);
  return saved || jsonb_build_object('missed',coalesce((select o.missed from private.occurrences o
    where o.owner_id=auth.uid() and o.id=(saved->>'occurrence_id')::uuid),false));
end $$;
revoke all on function public.task_details(jsonb) from public,anon;
grant execute on function public.task_details(jsonb) to authenticated;

-- Only the trusted scheduler may impersonate the provisioned owner. No actor
-- is accepted from its payload. The same planner and revision protocol apply.
create function public.scheduled_planner(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; previous text:=current_setting('request.jwt.claim.sub',true); saved jsonb;
begin
  if input->>'action' not in ('ensure','read') then raise exception 'Invalid scheduled action'; end if;
  select id into actor from private.owner;
  if actor is null then return null; end if;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  saved:=public.planner(input);
  perform set_config('request.jwt.claim.sub',coalesce(previous,''),true);
  return saved || jsonb_build_object('owner_id',actor);
end $$;
revoke all on function public.scheduled_planner(jsonb) from public,anon,authenticated;
grant execute on function public.scheduled_planner(jsonb) to service_role;
revoke all on function private.expire_mandatory(uuid,uuid,date,date),private.track_mandatory_dates() from public,anon,authenticated;
