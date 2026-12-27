-- List behavior is independent of the structural Board/List/Task hierarchy.
alter table private.items
  add column list_type text not null default 'regular' check(list_type in ('regular','daily')),
  add column allowance integer not null default 2 check(allowance>=0),
  add column boundary text not null default 'wrap' check(boundary in ('wrap','finish-cycle')),
  add column recurrence text check(recurrence in ('mandatory','rotational'));

create table private.occurrences (
  owner_id uuid not null,
  id uuid not null default gen_random_uuid(),
  task_id uuid not null,
  kind text not null check(kind in ('mandatory','rotational')),
  local_date date,
  cycle integer,
  checklist jsonb not null,
  skipped boolean not null default false,
  primary key(owner_id,id),
  foreign key(owner_id,task_id) references private.items(owner_id,id),
  check((kind='mandatory' and local_date is not null and cycle is null) or
    (kind='rotational' and local_date is null and cycle>=0)),
  unique(owner_id,task_id,local_date),
  unique(owner_id,task_id,cycle)
);
alter table private.occurrences enable row level security;
alter table private.assignments add column occurrence_id uuid;
alter table private.assignments add foreign key(owner_id,occurrence_id) references private.occurrences(owner_id,id);
alter table private.assignments drop constraint assignments_disposition_check;
alter table private.assignments add check(disposition in ('active','postponed','skipped'));
alter table private.completions drop constraint completions_type_check;
alter table private.completions add check(type in ('ordinary','mandatory','rotational'));
alter table private.completions add column occurrence_id uuid;
alter table private.completions add foreign key(owner_id,occurrence_id) references private.occurrences(owner_id,id);
drop index private.one_effective_completion;
create unique index one_effective_ordinary_completion on private.completions(owner_id,task_id) where not reversed and type='ordinary';
create unique index one_effective_occurrence_completion on private.completions(owner_id,occurrence_id) where not reversed;
create unique index one_definition_completion_per_date on private.completions(owner_id,task_id,local_date) where not reversed;

create function private.current_cycle(actor uuid, list_id uuid) returns integer
language plpgsql stable set search_path='' as $$
declare v_cycle integer := 0;
begin
  if not exists(select from private.items where owner_id=actor and parent_id=list_id and recurrence='rotational') then return 0; end if;
  loop
    exit when exists(select from private.items i where i.owner_id=actor and i.parent_id=list_id and i.recurrence='rotational'
      and not exists(select from private.occurrences o join private.completions c on c.owner_id=o.owner_id and c.occurrence_id=o.id and not c.reversed
        where o.owner_id=actor and o.task_id=i.id and o.cycle=v_cycle));
    v_cycle := v_cycle+1;
  end loop;
  return v_cycle;
end $$;

create function private.occurrence(actor uuid, task_id uuid, day date, cycle integer default null) returns uuid
language plpgsql set search_path='' as $$
declare task private.items%rowtype; found_id uuid;
begin
  select * into task from private.items where owner_id=actor and id=occurrence.task_id;
  if task.recurrence is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if cycle is null then
    select a.occurrence_id into found_id from private.assignments a join private.plans p on p.owner_id=a.owner_id and p.id=a.plan_id
      join private.occurrences o on o.owner_id=a.owner_id and o.id=a.occurrence_id and o.kind=task.recurrence
      where a.owner_id=actor and a.task_id=task.id and p.local_date=day;
    if found_id is not null then return found_id; end if;
    select c.occurrence_id into found_id from private.completions c where c.owner_id=actor and c.task_id=task.id and c.local_date=day and c.type=task.recurrence and not c.reversed;
    if found_id is not null then return found_id; end if;
  end if;
  if task.recurrence='rotational' then cycle := coalesce(cycle,private.current_cycle(actor,task.parent_id)); end if;
  insert into private.occurrences(owner_id,task_id,kind,local_date,cycle,checklist)
    values(actor,task.id,task.recurrence,case when task.recurrence='mandatory' then day end,cycle,
      (select coalesce(jsonb_agg(e || '{"checked":false}'::jsonb),'[]') from jsonb_array_elements(task.checklist) e)) on conflict do nothing;
  select o.id into found_id from private.occurrences o where o.owner_id=actor and o.task_id=task.id
    and o.kind=task.recurrence and (o.local_date=day or o.cycle=occurrence.cycle);
  return found_id;
end $$;

-- Keep the existing detail metadata and ordinary completion behavior.
alter function public.task_details(jsonb) rename to ordinary_task_details;
revoke all on function public.ordinary_task_details(jsonb) from public,anon,authenticated;
create function public.task_details(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); saved jsonb; day date; occurrence uuid; o private.occurrences%rowtype;
begin
  saved:=public.ordinary_task_details(input);
  select (current_timestamp at time zone timezone)::date into day from private.owner where id=actor;
  if saved->>'recurrence' is null and input->>'occurrence_id' is null then
    if saved->>'completion' is null then
      saved:=saved || jsonb_build_object('completion',(select to_jsonb(c)-'owner_id' from private.completions c
        where c.owner_id=actor and c.task_id=(saved->>'id')::uuid and c.local_date=day and not c.reversed));
    end if;
    return saved;
  end if;
  occurrence := (input->>'occurrence_id')::uuid;
  if occurrence is null then occurrence:=private.occurrence(actor,(saved->>'id')::uuid,coalesce((input->>'date')::date,day)); end if;
  select * into o from private.occurrences where owner_id=actor and id=occurrence and task_id=(saved->>'id')::uuid;
  if not found then raise exception 'Occurrence unavailable'; end if;
  return saved || jsonb_build_object('occurrence_id',o.id,'occurrence_date',coalesce(o.local_date,day),'cycle',o.cycle,'checklist',o.checklist,'skipped',o.skipped,
    'completion',(select to_jsonb(c)-'owner_id' from private.completions c where c.owner_id=actor and c.occurrence_id=o.id and not c.reversed));
end $$;
grant execute on function public.task_details(jsonb) to authenticated;
revoke all on function public.task_details(jsonb) from public,anon;

create or replace function public.workspace() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(case when i.kind='ordinary' then public.task_details(jsonb_build_object('id',i.id))
    else to_jsonb(i)-'owner_id'-'parent_kind' end order by i.position),'[]') from private.items i where owner_id=actor and completion_id is null);
end $$;

revoke all on function private.current_cycle(uuid,uuid),private.occurrence(uuid,uuid,date,integer) from public,anon,authenticated;

-- Transfer compatible progress when changing behavior; completed assignments keep
-- their original occurrence so conversion cannot rewrite completion history.
create function private.convert_recurrence(actor uuid, task_id uuid, new_kind text, day date) returns void
language plpgsql set search_path='' as $$
declare task private.items%rowtype; progress jsonb; next_occurrence uuid;
begin
  select * into task from private.items where owner_id=actor and id=convert_recurrence.task_id;
  if task.recurrence is not distinct from new_kind then return; end if;
  progress:=task.checklist;
  if task.recurrence is not null then
    select o.checklist into progress from private.occurrences o
      where o.owner_id=actor and o.task_id=task.id and o.kind=task.recurrence
        and (o.local_date=day or o.cycle is not null)
      order by exists(select from private.assignments a join private.plans p on p.owner_id=a.owner_id and p.id=a.plan_id
        where a.owner_id=actor and a.occurrence_id=o.id and p.local_date=day) desc,
        exists(select from private.completions c where c.owner_id=actor and c.occurrence_id=o.id and not c.reversed),o.cycle limit 1;
    progress:=coalesce(progress,task.checklist);
  end if;
  update private.items set recurrence=new_kind,checklist=case when new_kind is null then progress else
    (select coalesce(jsonb_agg(e || '{"checked":false}'::jsonb),'[]') from jsonb_array_elements(progress) e) end
    where owner_id=actor and id=task.id;
  if new_kind is not null then
    next_occurrence:=private.occurrence(actor,task.id,day);
    update private.occurrences set checklist=progress where owner_id=actor and id=next_occurrence
      and not skipped and not exists(select from private.completions c where c.owner_id=actor and c.occurrence_id=next_occurrence and not c.reversed);
  end if;
  update private.assignments a set occurrence_id=next_occurrence
    from private.plans p where a.owner_id=actor and p.owner_id=a.owner_id and p.id=a.plan_id and p.local_date=day and a.task_id=task.id
      and not exists(select from private.completions c where c.owner_id=actor and c.assignment_id=a.id and not c.reversed);
end $$;
revoke all on function private.convert_recurrence(uuid,uuid,text,date) from public,anon,authenticated;

create function private.ensure_dailies_block(actor uuid, plan uuid) returns uuid
language plpgsql set search_path='' as $$
declare v_snapshot jsonb; fallback uuid;
begin
  select p.snapshot into v_snapshot from private.plans p where p.owner_id=actor and p.id=plan;
  select (b->>'id')::uuid into fallback from jsonb_array_elements(v_snapshot->'blocks') b where b->>'system'='dailies';
  if fallback is null then
    fallback:=gen_random_uuid();
    v_snapshot:=jsonb_set(v_snapshot,'{blocks}',(v_snapshot->'blocks') || jsonb_build_array(jsonb_build_object(
      'id',fallback,'name','Dailies','category',null,'n',0,'start','','end','','list_order','[]'::jsonb,'excluded','[]'::jsonb,'system','dailies')));
    update private.plans p set snapshot=v_snapshot where p.owner_id=actor and p.id=plan;
  end if;
  return fallback;
end $$;
revoke all on function private.ensure_dailies_block(uuid,uuid) from public,anon,authenticated;

create or replace function public.organize(input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); item private.items%rowtype;
  receipt private.task_requests%rowtype; destination uuid; anchor uuid;
  ordered uuid[]; sibling uuid; saved jsonb; child record; day date;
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
  if input->>'action'='daily_list' then
    if item.kind<>'regular' then raise exception 'List unavailable'; end if;
    if input->>'list_type'='regular' and item.list_type='daily' and coalesce((input->>'confirm_recurrence_loss')::boolean,false)=false then raise exception 'Confirm loss of recurrence'; end if;
    update private.items set list_type=input->>'list_type', allowance=(input->>'allowance')::integer, boundary=input->>'boundary'
      where owner_id=actor and id=item.id;
    select (current_timestamp at time zone timezone)::date into day from private.owner where id=actor;
    for child in select id,recurrence from private.items where owner_id=actor and parent_id=item.id and completion_id is null loop
      perform private.convert_recurrence(actor,child.id,case when input->>'list_type'='daily' then coalesce(child.recurrence,'rotational') end,day);
      update private.items set revision=revision+1 where owner_id=actor and id=child.id;
    end loop;
  end if;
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
    if item.kind='ordinary' and item.parent_id<>destination then
      if item.recurrence is not null and (select list_type from private.items where owner_id=actor and id=destination)='regular'
        and not coalesce((input->>'confirm_recurrence_loss')::boolean,false) then raise exception 'Confirm loss of recurrence'; end if;
      select (current_timestamp at time zone timezone)::date into day from private.owner where id=actor;
      perform private.convert_recurrence(actor,item.id,case when (select list_type from private.items where owner_id=actor and id=destination)='daily' then coalesce(item.recurrence,'rotational') end,day);
    end if;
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

create function private.default_recurrence() returns trigger language plpgsql set search_path='' as $$
begin
  if new.kind='ordinary' and (select list_type from private.items where owner_id=new.owner_id and id=new.parent_id)='daily' then new.recurrence:='rotational'; end if;
  return new;
end $$;
create trigger default_recurrence before insert on private.items for each row execute function private.default_recurrence();
revoke all on function private.default_recurrence() from public,anon,authenticated;

create or replace function public.change_task(input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); task private.items%rowtype;
  receipt private.task_requests%rowtype; entry jsonb; saved jsonb; occurrence uuid; day date; occurrence_row private.occurrences%rowtype; completion private.completions%rowtype;
  request uuid := (input->>'request_id')::uuid;
  action text := input->>'action'; at_time timestamptz := clock_timestamp();
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  select * into receipt from private.task_requests where owner_id=actor and id=request;
  if found then
    if receipt.input <> input then raise exception 'Request already used'; end if;
    return receipt.result;
  end if;
  select * into task from private.items where owner_id=actor and id=(input->>'id')::uuid and kind='ordinary' for update;
  if not found then raise exception 'Task unavailable'; end if;
  select (at_time at time zone timezone)::date into day from private.owner where id=actor;
  if task.recurrence is not null and action<>'undo' then
    occurrence := (input->>'occurrence_id')::uuid;
    if occurrence is null then
      occurrence:=private.occurrence(actor,task.id,day);
    end if;
    select * into occurrence_row from private.occurrences where owner_id=actor and id=occurrence and task_id=task.id;
    if not found then raise exception 'Occurrence unavailable'; end if;
    if action<>'recurrence' and (input->>'date')::date is distinct from day then raise exception 'Current occurrence date required'; end if;
  end if;
  if action='undo' then
    select * into completion from private.completions where owner_id=actor and id=(input->>'completion_id')::uuid and task_id=task.id and not reversed;
    if not found or (completion.occurrence_id is not null and completion.local_date<>day) then raise exception 'Completion unavailable'; end if;
    occurrence:=completion.occurrence_id;
    update private.completions set reversed=true where owner_id=actor and id=completion.id;
    update private.items set completion_id=case when completion_id=completion.id then null else completion_id end,revision=revision+1 where owner_id=actor and id=task.id;
  else
    if task.completion_id is not null or (input->>'revision')::bigint is distinct from task.revision then
      raise exception 'Conflict: reload current Task' using errcode='40001', detail=public.task_details(jsonb_build_object('id',task.id))::text;
    end if;
    if task.recurrence is not null and (occurrence_row.skipped or exists(select from private.completions where owner_id=actor and occurrence_id=occurrence_row.id and not reversed)) then raise exception 'Occurrence unavailable'; end if;
    if action='recurrence' then
      if not exists(select from private.items where owner_id=actor and id=task.parent_id and list_type='daily') then raise exception 'Daily List required'; end if;
      if input->>'recurrence' is null then raise exception 'Recurrence required'; end if;
      perform private.convert_recurrence(actor,task.id,input->>'recurrence',day);
      update private.items set revision=revision+1 where owner_id=actor and id=task.id;
      occurrence:=private.occurrence(actor,task.id,day);
    elsif action='edit' then
      if input->>'recurrence' is not null and not exists(select from private.items where owner_id=actor and id=task.parent_id and list_type='daily') then raise exception 'Daily List required'; end if;
      if jsonb_typeof(input->'checklist') is distinct from 'array' or jsonb_typeof(input->'labels') is distinct from 'array' then raise exception 'Invalid details'; end if;
      for entry in select value from jsonb_array_elements(input->'checklist') loop
        if jsonb_typeof(entry->'title') is distinct from 'string' or length(btrim(entry->>'title')) not between 1 and 250
          or jsonb_typeof(entry->'checked') is distinct from 'boolean' or (entry->>'id')::uuid is null then raise exception 'Invalid checklist'; end if;
      end loop;
      if (select count(*) <> count(distinct value->>'id') from jsonb_array_elements(input->'checklist')) then raise exception 'Duplicate checklist identity'; end if;
      for entry in select value from jsonb_array_elements(input->'labels') loop
        if exists(select from private.labels where owner_id=actor and name=btrim(entry->>'name') and color<>entry->>'color' and revision is distinct from (entry->>'revision')::bigint) then
          raise exception 'Conflict: reload current label' using errcode='40001', detail=public.task_details(jsonb_build_object('id',task.id))::text;
        end if;
      end loop;
      update private.items set title=btrim(input->>'title'), description=coalesce(input->>'description',''), priority=(input->>'priority')::numeric,
        checklist=case when task.recurrence is null then input->'checklist' else (select coalesce(jsonb_agg(e || '{"checked":false}'::jsonb),'[]') from jsonb_array_elements(input->'checklist') e) end, revision=revision+1 where owner_id=actor and id=task.id;
      if occurrence is not null then update private.occurrences set checklist=input->'checklist' where owner_id=actor and id=occurrence; end if;
      if input->>'recurrence' is not null and input->>'recurrence' is distinct from task.recurrence then
        perform private.convert_recurrence(actor,task.id,input->>'recurrence',day);
        occurrence:=private.occurrence(actor,task.id,day);
      end if;
      delete from private.task_labels where owner_id=actor and task_id=task.id;
      for entry in select value from jsonb_array_elements(input->'labels') loop
        insert into private.labels(owner_id,name,color) values(actor,btrim(entry->>'name'),entry->>'color')
          on conflict(owner_id,name) do update set color=excluded.color, revision=private.labels.revision+1
            where private.labels.color<>excluded.color;
        insert into private.task_labels values(actor,task.id,btrim(entry->>'name'));
      end loop;
    elsif action='complete' then
      if exists(select from jsonb_array_elements(case when occurrence is null then task.checklist else occurrence_row.checklist end) e where not (e->>'checked')::boolean) then raise exception 'Finish the checklist first'; end if;
      if occurrence is not null then
        if exists(select from private.completions where owner_id=actor and task_id=task.id and local_date=day and not reversed) then raise exception 'Already completed today'; end if;
        if task.recurrence='mandatory' and occurrence_row.local_date<>day then raise exception 'Occurrence date mismatch'; end if;
      end if;
      insert into private.completions(owner_id,id,task_id,title,board,list,board_id,list_id,type,instant,local_date,occurrence_id)
        select actor,request,task.id,task.title,b.title,l.title,b.id,l.id,coalesce(task.recurrence,'ordinary'),at_time,(at_time at time zone owner_row.timezone)::date,occurrence
        from private.items l join private.items b on b.owner_id=l.owner_id and b.id=l.parent_id join private.owner owner_row on owner_row.id=actor
        where l.owner_id=actor and l.id=task.parent_id;
      update private.items set completion_id=case when occurrence is null then request end,revision=revision+1 where owner_id=actor and id=task.id;
    else raise exception 'Unknown action'; end if;
  end if;
  if action='undo' then saved:=public.task_details(jsonb_build_object('id',task.id));
  else saved := public.task_details(jsonb_build_object('id',task.id,'occurrence_id',occurrence)); end if;
  insert into private.task_requests values(actor,request,input,saved);
  return saved;
end $$;


create or replace function public.planner(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid(); action text := input->>'action'; today date; plan_date date;
  request uuid := (input->>'request_id')::uuid; receipt private.task_requests%rowtype;
  selected uuid; new_snapshot jsonb; plan private.plans%rowtype; assignment private.assignments%rowtype;
  task private.items%rowtype; current_list uuid; block uuid; target uuid; sibling uuid; ordered uuid[];
  saved jsonb; day_key text;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  select (current_timestamp at time zone timezone)::date into today from private.owner where id=actor;
  plan_date := coalesce((input->>'date')::date,today);
  if action in ('override','edit_day') and plan_date<today then raise exception 'Past Daily Plans are read only'; end if;
  insert into private.planner_settings(owner_id) values(actor) on conflict do nothing;
  if action not in ('read','ensure') then
    if request is null then raise exception 'Request required'; end if;
    select * into receipt from private.task_requests where owner_id=actor and id=request;
    if found then
      if receipt.input<>input then raise exception 'Request already used'; end if;
      return receipt.result;
    end if;
    if (input->>'revision')::bigint is distinct from (select revision from private.planner_settings where owner_id=actor) then
      raise exception 'Conflict: reload planner' using errcode='40001';
    end if;
  end if;
  if action='category' then
    insert into private.categories values(actor,(input->>'id')::uuid,btrim(input->>'title'))
      on conflict(owner_id,id) do update set title=excluded.title;
  elsif action='map' then
    if not exists(select from private.items where owner_id=actor and id=(input->>'list_id')::uuid and kind='regular') then raise exception 'List unavailable'; end if;
    delete from private.list_categories where owner_id=actor and list_id=(input->>'list_id')::uuid;
    if input->>'category' is not null then
      insert into private.list_categories values(actor,(input->>'list_id')::uuid,(input->>'category')::uuid);
    end if;
  elsif action='template' then
    perform private.validate_blocks(actor,input->'blocks',false);
    insert into private.templates values(actor,(input->>'id')::uuid,btrim(input->>'title'),input->'blocks')
      on conflict(owner_id,id) do update set title=excluded.title,blocks=excluded.blocks;
  elsif action='delete_template' then
    delete from private.templates where owner_id=actor and id=(input->>'id')::uuid;
    if not found then raise exception 'Template unavailable'; end if;
  elsif action in ('weekday','override') then
    selected := (input->>'template_id')::uuid;
    if selected is not null and not exists(select from private.templates where owner_id=actor and id=selected) then raise exception 'Template unavailable'; end if;
    if action='weekday' then
      if (input->>'weekday')::integer is null or (input->>'weekday')::integer not between 0 and 6 then raise exception 'Invalid weekday'; end if;
      day_key := 'weekday:' || (input->>'weekday')::integer;
    else day_key := plan_date::text; end if;
    if coalesce((input->>'clear')::boolean,false) then
      delete from private.template_days where owner_id=actor and private.template_days.day=day_key;
    else
      insert into private.template_days values(actor,day_key,selected) on conflict on constraint template_days_pkey do update set template_id=excluded.template_id;
    end if;
  elsif action not in ('read','ensure','edit_day','add','move','remove','refresh','skip') then raise exception 'Unknown planner action';
  end if;

  if action='ensure' and plan_date=today then
    select template_id into selected from private.template_days where owner_id=actor and private.template_days.day=plan_date::text;
    if not found then
      select template_id into selected from private.template_days where owner_id=actor and private.template_days.day='weekday:' || extract(dow from plan_date)::integer;
    end if;
    insert into private.plans(owner_id,local_date,template_id,snapshot) values(actor,plan_date,selected,private.plan_snapshot(actor,selected)) on conflict do nothing;
  end if;
  select * into plan from private.plans where owner_id=actor and local_date=plan_date;
  if action='override' and plan.id is not null then
    if coalesce((input->>'clear')::boolean,false) then
      select template_id into selected from private.template_days where owner_id=actor and private.template_days.day='weekday:' || extract(dow from plan_date)::integer;
    end if;
    new_snapshot := private.plan_snapshot(actor,selected);
  elsif action='edit_day' then
    if plan.id is null or plan_date<>today then raise exception 'Open today to edit its Blocks'; end if;
    perform private.validate_blocks(actor,input->'blocks',(plan.snapshot->>'blank')::boolean);
    new_snapshot := plan.snapshot || jsonb_build_object('blocks',input->'blocks');
    selected := plan.template_id;
  end if;
  if new_snapshot is not null then
    update private.plans set template_id=selected,snapshot=new_snapshot where owner_id=actor and id=plan.id;
    perform private.map_capacity(actor,plan.id,new_snapshot);
    plan.snapshot := new_snapshot;
  end if;

  if action='refresh' or new_snapshot is not null then
    if plan.id is null or plan_date<>today then raise exception 'Open today to refresh'; end if;
    -- Retain compatible edits; template replacement carries spent capacity,
    -- while explicit refresh releases the charge of work that lost eligibility.
    -- Completed and explicitly postponed assignments remain historical facts.
    for assignment in select a.* from private.assignments a join private.items i on i.owner_id=a.owner_id and i.id=a.task_id
      where a.owner_id=actor and a.plan_id=plan.id and a.disposition='active' and i.completion_id is null and i.recurrence is distinct from 'mandatory' order by a.position loop
      select parent_id into current_list from private.items where owner_id=actor and id=assignment.task_id;
      if not private.block_accepts(actor,plan.snapshot,assignment.block_id,current_list) then
        select (b->>'id')::uuid into block from jsonb_array_elements(plan.snapshot->'blocks') b
          where private.block_accepts(actor,plan.snapshot,(b->>'id')::uuid,current_list) limit 1;
        update private.assignments set block_id=block,disposition=case when block is null then 'postponed' else 'active' end,
          capacity_block=case when origin='automatic' and new_snapshot is null then block else capacity_block end,
          capacity_released=case when origin='automatic' and new_snapshot is null then block is null else capacity_released end,
          capacity_category=case when origin='automatic' and new_snapshot is null and block is not null then
            (select (b->>'category')::uuid from jsonb_array_elements(plan.snapshot->'blocks') b where (b->>'id')::uuid=block)
            else capacity_category end
          where owner_id=actor and id=assignment.id;
      end if;
    end loop;
    update private.plans set generated=false where owner_id=actor and id=plan.id;
  end if;
  if action in ('add','move','remove','skip') then
    if plan.id is null or plan_date<>today then raise exception 'Open today to edit assignments'; end if;
    select * into task from private.items where owner_id=actor and id=(input->>'task_id')::uuid and kind='ordinary' and completion_id is null;
    if not found then raise exception 'Task unavailable'; end if;
    if task.recurrence='mandatory' and action='remove' then raise exception 'Use Skip today'; end if;
    if exists(select from private.completions where owner_id=actor and task_id=task.id and local_date=today and not reversed) then raise exception 'Already completed today'; end if;
    if action='skip' then
      if task.recurrence is distinct from 'mandatory' then raise exception 'Mandatory Task required'; end if;
      update private.occurrences set skipped=true where owner_id=actor and id=private.occurrence(actor,task.id,today);
      update private.assignments set disposition='skipped' where owner_id=actor and plan_id=plan.id and task_id=task.id;
    elsif action='remove' then
      update private.assignments set disposition='postponed',block_id=null where owner_id=actor and plan_id=plan.id and task_id=task.id;
      if not found then raise exception 'Assignment unavailable'; end if;
    else
      block := (input->>'block_id')::uuid;
      if not private.block_accepts(actor,plan.snapshot,block,task.parent_id) then raise exception 'Incompatible Block'; end if;
      if action='add' then
        insert into private.assignments(owner_id,plan_id,task_id,source_list,block_id,occurrence_id) values(actor,plan.id,task.id,task.parent_id,block,private.occurrence(actor,task.id,today));
      else
        update private.assignments set block_id=block,disposition='active' where owner_id=actor and plan_id=plan.id and task_id=task.id;
        if not found then raise exception 'Assignment unavailable'; end if;
      end if;
      target := (input->>'before')::uuid;
      select coalesce(array_agg(task_id order by position),'{}') into ordered from private.assignments
        where owner_id=actor and plan_id=plan.id and block_id=block and disposition='active' and task_id<>task.id;
      if target is null then ordered := array_append(ordered,task.id);
      elsif not target=any(ordered) then raise exception 'Invalid position';
      else ordered := ordered[1:array_position(ordered,target)-1] || array[task.id] || ordered[array_position(ordered,target):]; end if;
      foreach sibling in array ordered loop
        update private.assignments set position=DEFAULT where owner_id=actor and plan_id=plan.id and task_id=sibling;
      end loop;
    end if;
  end if;
  if action='refresh' or new_snapshot is not null then perform private.reconcile_mandatory(actor,plan.id); end if;
  if action not in ('read','ensure') then update private.planner_settings set revision=revision+1 where owner_id=actor; end if;
  saved := private.planner_state(actor,plan_date);
  if action not in ('read','ensure') then insert into private.task_requests values(actor,request,input,saved); end if;
  return saved;
end $$;

create function private.reconcile_mandatory(actor uuid, plan uuid) returns void
language plpgsql set search_path='' as $$
declare p private.plans%rowtype; a record; destination uuid;
begin
  select * into p from private.plans where owner_id=actor and id=plan;
  for a in select placement.*,i.parent_id from private.assignments placement join private.items i on i.owner_id=placement.owner_id and i.id=placement.task_id
    where placement.owner_id=actor and placement.plan_id=plan and i.recurrence='mandatory' and placement.disposition='active'
    and not exists(select from private.completions c where c.owner_id=placement.owner_id and c.occurrence_id=placement.occurrence_id and not c.reversed) loop
    select (b->>'id')::uuid into destination from jsonb_array_elements(p.snapshot->'blocks') b
      where not (p.snapshot->>'blank')::boolean and b->>'system' is distinct from 'dailies'
        and private.block_accepts(actor,p.snapshot,(b->>'id')::uuid,a.parent_id)
      order by ((b->>'id')::uuid=a.block_id) desc limit 1;
    if destination is null then
      destination:=private.ensure_dailies_block(actor,p.id);
      select snapshot into p.snapshot from private.plans where owner_id=actor and id=p.id;
    end if;
    update private.assignments set block_id=destination,capacity_block=null,capacity_released=true,
      occurrence_id=private.occurrence(actor,a.task_id,p.local_date)
      where owner_id=actor and id=a.id;
  end loop;
end $$;
revoke all on function private.reconcile_mandatory(uuid,uuid) from public,anon,authenticated;

create function private.restore_recurring_placement() returns trigger
language plpgsql set search_path='' as $$
declare a record; destination uuid; next_occurrence uuid; day date;
begin
  for a in select placement.id,placement.plan_id,placement.block_id,placement.task_id,placement.disposition,p.snapshot,i.parent_id,i.recurrence from private.assignments placement
    join private.plans p on p.owner_id=placement.owner_id and p.id=placement.plan_id
    join private.items i on i.owner_id=placement.owner_id and i.id=placement.task_id
    join private.owner o on o.id=placement.owner_id
    where placement.owner_id=new.owner_id and placement.occurrence_id=new.occurrence_id
      and p.local_date=(current_timestamp at time zone o.timezone)::date loop
    select (current_timestamp at time zone timezone)::date into day from private.owner where id=new.owner_id;
    next_occurrence:=private.occurrence(new.owner_id,a.task_id,day);
    update private.assignments set occurrence_id=next_occurrence where owner_id=new.owner_id and id=a.id;
    if a.disposition<>'active' then continue; end if;
    if a.recurrence='mandatory' then perform private.reconcile_mandatory(new.owner_id,a.plan_id);
    elsif not private.block_accepts(new.owner_id,a.snapshot,a.block_id,a.parent_id) then
      select (b->>'id')::uuid into destination from jsonb_array_elements(a.snapshot->'blocks') b
        where private.block_accepts(new.owner_id,a.snapshot,(b->>'id')::uuid,a.parent_id) limit 1;
      update private.assignments set block_id=destination,disposition=case when destination is null then 'postponed' else 'active' end
        where owner_id=new.owner_id and id=a.id;
    end if;
  end loop;
  return new;
end $$;
create trigger restore_recurring_placement after update of reversed on private.completions
  for each row when (not old.reversed and new.reversed and new.occurrence_id is not null)
  execute function private.restore_recurring_placement();
revoke all on function private.restore_recurring_placement() from public,anon,authenticated;


create or replace function private.planner_state(actor uuid, day date) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'revision',(select revision from private.planner_settings where owner_id=actor),
    'today',(select (current_timestamp at time zone timezone)::date from private.owner where id=actor),
    'categories',(select coalesce(jsonb_agg(to_jsonb(c)-'owner_id' order by title),'[]') from private.categories c where owner_id=actor),
    'mappings',(select coalesce(jsonb_agg(to_jsonb(m)-'owner_id'),'[]') from private.list_categories m where owner_id=actor),
    'templates',(select coalesce(jsonb_agg(to_jsonb(t)-'owner_id' order by title),'[]') from private.templates t where owner_id=actor),
    'days',(select coalesce(jsonb_agg(to_jsonb(d)-'owner_id'),'[]') from private.template_days d where owner_id=actor),
    'plan',(select to_jsonb(p)-'owner_id' || jsonb_build_object('assignments',(
      select coalesce(jsonb_agg(to_jsonb(a)-'owner_id' || jsonb_build_object('task',public.task_details(jsonb_build_object('id',a.task_id,'occurrence_id',a.occurrence_id,'date',p.local_date))) order by position),'[]')
      from private.assignments a where a.owner_id=actor and a.plan_id=p.id)) from private.plans p where owner_id=actor and local_date=day)
  )
$$;


-- Candidate membership comes from surviving completion credits, never tentative selections.
create function private.recurring_candidates(actor uuid, day date) returns jsonb
language plpgsql stable set search_path='' as $$
declare l record; t record; current_cycle integer; cycle_number integer; candidates jsonb:='[]';
begin
  for l in select * from private.items where owner_id=actor and kind='regular' and list_type='daily' order by position loop
    current_cycle:=private.current_cycle(actor,l.id);
    for cycle_number in current_cycle..current_cycle+case when l.boundary='wrap' then 1 else 0 end loop
      for t in select i.* from private.items i where i.owner_id=actor and i.parent_id=l.id and i.recurrence='rotational'
        and not exists(select from private.occurrences o join private.completions c on c.owner_id=o.owner_id and c.occurrence_id=o.id and not c.reversed
          where o.owner_id=actor and o.task_id=i.id and o.cycle=cycle_number)
        and not exists(select from private.completions c where c.owner_id=actor and c.task_id=i.id and c.local_date=day and not c.reversed)
        order by case when exists(select from private.assignments a join private.plans p on p.owner_id=a.owner_id and p.id=a.plan_id
          where a.owner_id=actor and a.task_id=i.id and a.source_list=l.id and a.disposition='postponed' and p.local_date<day
          and not exists(select from private.completions c where c.owner_id=a.owner_id and c.occurrence_id=a.occurrence_id and not c.reversed)) then 0 else 1 end,i.position loop
        candidates:=candidates || jsonb_build_array(jsonb_build_object('id',t.id,'parent_id',l.id,'cycle',cycle_number));
      end loop;
    end loop;
  end loop;
  return candidates;
end $$;
revoke all on function private.recurring_candidates(uuid,date) from public,anon,authenticated;

create or replace function public.rotation(actor uuid, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p private.plans%rowtype; today date; selection jsonb; occurrence uuid; destination uuid; mandatory boolean;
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
      mandatory:=coalesce((selection->>'mandatory')::boolean,false);
      occurrence:=private.occurrence(actor,(selection->>'task_id')::uuid,today,(selection->>'cycle')::integer);
      destination:=(selection->>'charged_block')::uuid;
      if mandatory and destination is null then
        destination:=private.ensure_dailies_block(actor,p.id);
        select snapshot into p.snapshot from private.plans where owner_id=actor and id=p.id;
      end if;
      insert into private.assignments(owner_id,plan_id,task_id,source_list,origin,original_sequence,charged_block,block_id,category,capacity_block,capacity_category,occurrence_id)
      values(actor,p.id,(selection->>'task_id')::uuid,(selection->>'source_list')::uuid,case when mandatory then 'manual' else 'automatic' end,
        (selection->>'original_sequence')::bigint,case when not mandatory then destination end,destination,(selection->>'category')::uuid,case when not mandatory then destination end,(selection->>'category')::uuid,occurrence);
    end loop;
    update private.plans set generated=true where owner_id=actor and id=p.id;
    update private.planner_settings set revision=revision+1 where owner_id=actor;
    return 'true';
  end if;
  return jsonb_build_object('revision',(select revision from private.planner_settings where owner_id=actor),
    'generated',p.generated,
    'assignments',(select coalesce(jsonb_agg(jsonb_build_object('source_list',a.source_list,'category',a.category,'task_id',a.task_id,'recurrence',i.recurrence,'original_sequence',a.original_sequence,'capacity_block',a.capacity_block) order by a.original_sequence),'[]') from private.assignments a join private.items i on i.owner_id=a.owner_id and i.id=a.task_id where a.owner_id=actor and a.plan_id=p.id and a.origin='automatic'),
    'plan',to_jsonb(p)-'owner_id',
    'daily_lists',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'category',m.category,'allowance',i.allowance) order by i.position),'[]')
      from private.items i left join private.list_categories m on m.owner_id=i.owner_id and m.list_id=i.id where i.owner_id=actor and i.kind='regular' and i.list_type='daily'),
    'recurring',private.recurring_candidates(actor,today),
    'excluded_tasks',(select coalesce(jsonb_agg(task_id),'[]') from private.assignments where owner_id=actor and plan_id=p.id),
    'mandatory',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'parent_id',i.parent_id,'category',m.category) order by i.position),'[]')
      from private.items i left join private.list_categories m on m.owner_id=i.owner_id and m.list_id=i.parent_id
      where i.owner_id=actor and i.recurrence='mandatory'
      and not exists(select from private.assignments a where a.owner_id=actor and a.plan_id=p.id and a.task_id=i.id)
      and not exists(select from private.completions c where c.owner_id=actor and c.task_id=i.id and c.local_date=today and not c.reversed)),
    'lists',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'category',m.category) order by i.position),'[]')
      from private.items i join private.list_categories m on m.owner_id=i.owner_id and m.list_id=i.id where i.owner_id=actor and i.kind='regular' and i.list_type='regular'),
    'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'parent_id',i.parent_id) order by
      case when exists(select from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
        where a.owner_id=actor and a.task_id=i.id and a.source_list=i.parent_id and a.disposition='postponed' and d.local_date<today) then 0 else 1 end,
      i.position,i.id),'[]') from private.items i
      where i.owner_id=actor and i.kind='ordinary' and i.recurrence is null and i.completion_id is null
      and not exists(select from private.completions c where c.owner_id=actor and c.task_id=i.id and c.local_date=today and not c.reversed)
      and not exists(select from private.assignments a where a.owner_id=actor and a.plan_id=p.id and a.task_id=i.id)),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('category',a.category,'source_list',a.source_list,
      'completed',exists(select from private.completions c where c.owner_id=actor and c.assignment_id=a.id and not c.reversed),
      'local_date',d.local_date,'original_sequence',a.original_sequence) order by d.local_date desc,a.original_sequence),'[]')
      from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
      where a.owner_id=actor and a.origin='automatic' and a.occurrence_id is null and d.local_date<today));
end $$;
