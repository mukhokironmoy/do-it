-- Dates are owner-local calendar facts; optional times never change Block timing.
alter table private.items
  add column deadline date,
  add column due_time time,
  add column scheduled_date date,
  add column scheduled_start time,
  add column scheduled_end time,
  add check(due_time is null or deadline is not null),
  add check((scheduled_date is null and scheduled_start is null and scheduled_end is null) or
    (scheduled_date is not null and scheduled_start is not null and scheduled_end is not null and scheduled_end>scheduled_start)),
  add check((deadline is null and scheduled_date is null) or (kind='ordinary' and recurrence is null));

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
      update private.items set
        deadline=case when input ? 'deadline' then nullif(input->>'deadline','')::date else deadline end,
        due_time=case when input ? 'due_time' then nullif(input->>'due_time','')::time else due_time end,
        scheduled_date=case when input ? 'scheduled_date' then nullif(input->>'scheduled_date','')::date else scheduled_date end,
        scheduled_start=case when input ? 'scheduled_start' then nullif(input->>'scheduled_start','')::time else scheduled_start end,
        scheduled_end=case when input ? 'scheduled_end' then nullif(input->>'scheduled_end','')::time else scheduled_end end
        where owner_id=actor and id=task.id;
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
      if input->>'list_type'='daily' then
        if exists(select from private.items where owner_id=actor and id=child.id and (deadline is not null or scheduled_date is not null)) and not coalesce((input->>'confirm_date_loss')::boolean,false) then raise exception 'Confirm loss of dates'; end if;
        update private.items set deadline=null,due_time=null,scheduled_date=null,scheduled_start=null,scheduled_end=null where owner_id=actor and id=child.id;
      end if;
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
      if (select list_type from private.items where owner_id=actor and id=destination)='daily' then
        if (item.deadline is not null or item.scheduled_date is not null) and not coalesce((input->>'confirm_date_loss')::boolean,false) then raise exception 'Confirm loss of dates'; end if;
        update private.items set deadline=null,due_time=null,scheduled_date=null,scheduled_start=null,scheduled_end=null where owner_id=actor and id=item.id;
      end if;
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
    'assignments',(select coalesce(jsonb_agg(jsonb_build_object('source_list',a.source_list,'category',a.category,'task_id',a.task_id,'recurrence',i.recurrence,'original_sequence',a.original_sequence,'capacity_block',a.capacity_block,'capacity_released',a.capacity_released) order by a.original_sequence),'[]') from private.assignments a join private.items i on i.owner_id=a.owner_id and i.id=a.task_id where a.owner_id=actor and a.plan_id=p.id and a.origin='automatic'),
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
      where i.owner_id=actor and i.kind='ordinary' and i.recurrence is null and i.completion_id is null and i.deadline is null and i.scheduled_date is null
      and not exists(select from private.completions c where c.owner_id=actor and c.task_id=i.id and c.local_date=today and not c.reversed)
      and not exists(select from private.assignments a where a.owner_id=actor and a.plan_id=p.id and a.task_id=i.id)),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('category',a.category,'source_list',a.source_list,
      'completed',exists(select from private.completions c where c.owner_id=actor and c.assignment_id=a.id and not c.reversed),
      'local_date',d.local_date,'original_sequence',a.original_sequence) order by d.local_date desc,a.original_sequence),'[]')
      from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
      where a.owner_id=actor and a.origin='automatic' and a.occurrence_id is null and not a.capacity_released and d.local_date<today));
end $$;
-- One derived entry holds both date properties. Reading future dates never creates a plan.
create function private.schedule(actor uuid, day date) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'task',public.task_details(jsonb_build_object('id',i.id)),
    'missed',coalesce(i.scheduled_date<day,false),
    'overdue',coalesce(i.deadline<day or (i.deadline=day and i.due_time is not null and
      i.due_time<(current_timestamp at time zone o.timezone)::time and day=(current_timestamp at time zone o.timezone)::date),false))
    order by coalesce(i.scheduled_date<day,false),
      (case when i.scheduled_date<=day then i.scheduled_start else i.due_time end) nulls last,
      case when (case when i.scheduled_date<=day then i.scheduled_start else i.due_time end) is null then i.priority end desc,
      i.deadline nulls last,i.id),'[]')
  from private.items i join private.owner o on o.id=i.owner_id
  where i.owner_id=actor and i.kind='ordinary' and i.completion_id is null and
    (i.scheduled_date<=day or i.deadline<=day)
$$;
revoke all on function private.schedule(uuid,date) from public,anon,authenticated;

alter function private.planner_state(uuid,date) rename to unscheduled_planner_state;

-- A pending automatic assignment loses eligibility as soon as dates are added.
-- Manual early placements remain saved and are masked by schedule precedence.
create function private.reconcile_dates() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.completion_id is null and old.deadline is null and old.scheduled_date is null
    and (new.deadline is not null or new.scheduled_date is not null) then
    update private.assignments a set block_id=null,capacity_block=null,capacity_released=true
      from private.plans p,private.owner o
      where a.owner_id=new.owner_id and a.task_id=new.id and a.origin='automatic'
        and a.disposition='active' and p.owner_id=a.owner_id and p.id=a.plan_id
        and o.id=a.owner_id and p.local_date=(current_timestamp at time zone o.timezone)::date
        and not exists(select from private.completions c where c.owner_id=a.owner_id and c.assignment_id=a.id and not c.reversed);
  end if;
  return new;
end $$;
create trigger reconcile_dates after update of deadline,due_time,scheduled_date,scheduled_start,scheduled_end on private.items
  for each row execute function private.reconcile_dates();
revoke all on function private.reconcile_dates() from public,anon,authenticated;

create or replace function private.planner_state(actor uuid, day date) returns jsonb
language plpgsql stable set search_path='' as $$
declare saved jsonb; entries jsonb;
begin
  saved:=private.unscheduled_planner_state(actor,day);
  entries:=private.schedule(actor,day);
  if saved->>'plan' is not null then
    saved:=jsonb_set(saved,'{plan,assignments}',(select coalesce(jsonb_agg(
      case when exists(select from jsonb_array_elements(entries) e where e->'task'->>'id'=a->>'task_id')
      then a || jsonb_build_object('block_id',null) else a end),'[]')
      from jsonb_array_elements(saved->'plan'->'assignments') a));
  end if;
  return saved || jsonb_build_object('schedule',entries);
end $$;

revoke all on function private.planner_state(uuid,date) from public,anon,authenticated;

create or replace function public.planner(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid(); action text := input->>'action'; today date; plan_date date;
  request uuid := (input->>'request_id')::uuid; receipt private.task_requests%rowtype;
  selected uuid; new_snapshot jsonb; plan private.plans%rowtype; assignment private.assignments%rowtype;
  task private.items%rowtype; current_list uuid; block uuid; target uuid; sibling uuid; ordered uuid[];
  saved jsonb; day_key text; restore_charge boolean;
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
      where a.owner_id=actor and a.plan_id=plan.id and a.disposition='active' and i.completion_id is null and i.recurrence is distinct from 'mandatory' and (a.origin='manual' or (a.capacity_released and a.block_id is not null) or (i.deadline is null and i.scheduled_date is null)) order by a.position loop
      restore_charge:=assignment.origin='automatic' and assignment.capacity_released and assignment.block_id is null;
      select parent_id into current_list from private.items where owner_id=actor and id=assignment.task_id;
      if not private.block_accepts(actor,plan.snapshot,assignment.block_id,current_list) then
        select (b->>'id')::uuid into block from jsonb_array_elements(plan.snapshot->'blocks') b
          where private.block_accepts(actor,plan.snapshot,(b->>'id')::uuid,current_list)
            and (not restore_charge or (b->>'n')::integer>(select count(*) from private.assignments occupied
              where occupied.owner_id=actor and occupied.plan_id=plan.id and occupied.capacity_block=(b->>'id')::uuid)) limit 1;
        -- Released work can only reclaim unused automatic capacity. A manual
        -- move remains an extra without reviving the original capacity charge.
        if block is null and restore_charge then continue; end if;
        update private.assignments set block_id=block,disposition=case when block is null then 'postponed' else 'active' end,
          capacity_block=case when origin='automatic' and (restore_charge or (new_snapshot is null and not assignment.capacity_released)) then block else capacity_block end,
          capacity_released=case when origin='automatic' and (restore_charge or (new_snapshot is null and not assignment.capacity_released)) then block is null else capacity_released end,
          capacity_category=case when origin='automatic' and (restore_charge or (new_snapshot is null and not assignment.capacity_released)) and block is not null then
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


create or replace function private.restore_undone_placement() returns trigger
language plpgsql set search_path='' as $$
declare saved record; destination uuid;
begin
  for saved in select a.id,a.block_id,a.capacity_released,p.snapshot from private.assignments a
    join private.plans p on p.owner_id=a.owner_id and p.id=a.plan_id
    join private.owner o on o.id=a.owner_id
    where a.owner_id=new.owner_id and a.task_id=new.id and a.disposition='active'
      and p.local_date=(current_timestamp at time zone o.timezone)::date loop
    -- A direct completion of detached dated work must not allocate it on Undo.
    if saved.capacity_released and saved.block_id is null then continue; end if;
    if not private.block_accepts(new.owner_id,saved.snapshot,saved.block_id,new.parent_id) then
      select (b->>'id')::uuid into destination from jsonb_array_elements(saved.snapshot->'blocks') b
        where private.block_accepts(new.owner_id,saved.snapshot,(b->>'id')::uuid,new.parent_id) limit 1;
      update private.assignments set block_id=destination,
        disposition=case when destination is null then 'postponed' else 'active' end
        where owner_id=new.owner_id and id=saved.id;
      update private.planner_settings set revision=revision+1 where owner_id=new.owner_id;
    end if;
  end loop;
  return new;
end $$;
