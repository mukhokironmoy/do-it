-- Keep the original automatic charge immutable; current capacity survives template replacement.
alter table private.assignments add column capacity_block uuid;
alter table private.assignments add column capacity_released boolean not null default false;
update private.assignments set capacity_block=charged_block where origin='automatic';
create function private.map_capacity(actor uuid, plan uuid, snapshot jsonb) returns void
language plpgsql set search_path='' as $$
declare a record; b jsonb; consumed integer; destination uuid;
begin
  for a in select id,category,row_number() over(partition by category order by original_sequence) as ordinal
    from private.assignments where owner_id=actor and plan_id=plan and origin='automatic' and not capacity_released loop
    consumed := 0; destination := null;
    for b in select value from jsonb_array_elements(snapshot->'blocks') loop
      if (b->>'category')::uuid=a.category then
        destination := (b->>'id')::uuid;
        consumed := consumed+(b->>'n')::integer;
        exit when consumed>=a.ordinal;
      end if;
    end loop;
    update private.assignments set capacity_block=destination where owner_id=actor and id=a.id;
  end loop;
end $$;
revoke all on function private.map_capacity(uuid,uuid,jsonb) from public,anon,authenticated;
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
  elsif action not in ('read','ensure','edit_day','add','move','remove','refresh') then raise exception 'Unknown planner action';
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
    -- Keep compatible manual placement, otherwise select the first compatible Block.
    -- Completed assignments retain their historical placement even if its Block is gone.
    for assignment in select a.* from private.assignments a join private.items i on i.owner_id=a.owner_id and i.id=a.task_id
      where a.owner_id=actor and a.plan_id=plan.id and i.completion_id is null and a.disposition='active' loop
      select parent_id into current_list from private.items where owner_id=actor and id=assignment.task_id;
      if not private.block_accepts(actor,new_snapshot,assignment.block_id,current_list) then
        select (b->>'id')::uuid into block from jsonb_array_elements(new_snapshot->'blocks') b
          where private.block_accepts(actor,new_snapshot,(b->>'id')::uuid,current_list) limit 1;
        update private.assignments set block_id=block,disposition=case when block is null then 'postponed' else 'active' end
          where owner_id=actor and id=assignment.id;
      end if;
    end loop;
    perform private.map_capacity(actor,plan.id,new_snapshot);
    plan.snapshot := new_snapshot;
  end if;

  if action='refresh' or new_snapshot is not null then
    if plan.id is null or plan_date<>today then raise exception 'Open today to refresh'; end if;
    for assignment in select a.* from private.assignments a join private.items i on i.owner_id=a.owner_id and i.id=a.task_id
      where a.owner_id=actor and a.plan_id=plan.id and a.disposition='active' and i.completion_id is null order by a.position loop
      select parent_id into current_list from private.items where owner_id=actor and id=assignment.task_id;
      if not private.block_accepts(actor,plan.snapshot,assignment.block_id,current_list) then
        select (b->>'id')::uuid into block from jsonb_array_elements(plan.snapshot->'blocks') b
          where private.block_accepts(actor,plan.snapshot,(b->>'id')::uuid,current_list) limit 1;
        update private.assignments set block_id=block,disposition=case when block is null then 'postponed' else 'active' end,
          capacity_block=case when origin='automatic' then null else capacity_block end,
          capacity_released=case when origin='automatic' then true else capacity_released end
          where owner_id=actor and id=assignment.id;
      end if;
    end loop;
    update private.plans set generated=false where owner_id=actor and id=plan.id;
  end if;
  if action in ('add','move','remove') then
    if plan.id is null or plan_date<>today then raise exception 'Open today to edit assignments'; end if;
    select * into task from private.items where owner_id=actor and id=(input->>'task_id')::uuid and kind='ordinary' and completion_id is null;
    if not found then raise exception 'Task unavailable'; end if;
    if action='remove' then
      update private.assignments set disposition='postponed',block_id=null where owner_id=actor and plan_id=plan.id and task_id=task.id;
      if not found then raise exception 'Assignment unavailable'; end if;
    else
      block := (input->>'block_id')::uuid;
      if not private.block_accepts(actor,plan.snapshot,block,task.parent_id) then raise exception 'Incompatible Block'; end if;
      if action='add' then
        insert into private.assignments(owner_id,plan_id,task_id,source_list,block_id) values(actor,plan.id,task.id,task.parent_id,block);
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
  if action not in ('read','ensure') then update private.planner_settings set revision=revision+1 where owner_id=actor; end if;
  saved := private.planner_state(actor,plan_date);
  if action not in ('read','ensure') then insert into private.task_requests values(actor,request,input,saved); end if;
  return saved;
end $$;

create or replace function public.rotation(actor uuid, input jsonb) returns jsonb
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
      insert into private.assignments(owner_id,plan_id,task_id,source_list,origin,original_sequence,charged_block,block_id,category,capacity_block)
      values(actor,p.id,(selection->>'task_id')::uuid,(selection->>'source_list')::uuid,'automatic',
        (selection->>'original_sequence')::bigint,(selection->>'charged_block')::uuid,(selection->>'charged_block')::uuid,(selection->>'category')::uuid,(selection->>'charged_block')::uuid);
    end loop;
    update private.plans set generated=true where owner_id=actor and id=p.id;
    update private.planner_settings set revision=revision+1 where owner_id=actor;
    return 'true';
  end if;
  return jsonb_build_object('revision',(select revision from private.planner_settings where owner_id=actor),
    'generated',p.generated,
    'assignments',(select coalesce(jsonb_agg(jsonb_build_object('source_list',source_list,'category',category,'original_sequence',original_sequence,'capacity_block',capacity_block) order by original_sequence),'[]') from private.assignments where owner_id=actor and plan_id=p.id and origin='automatic'),
    'plan',to_jsonb(p)-'owner_id',
    'lists',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'category',m.category) order by i.position),'[]')
      from private.items i join private.list_categories m on m.owner_id=i.owner_id and m.list_id=i.id where i.owner_id=actor and i.kind='regular'),
    'tasks',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'parent_id',i.parent_id) order by
      (select min(d.local_date) from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
        where a.owner_id=actor and a.task_id=i.id and a.source_list=i.parent_id and a.disposition='postponed' and d.local_date<today) nulls last,
      i.position,i.id),'[]') from private.items i
      where i.owner_id=actor and i.kind='ordinary' and i.completion_id is null
      and not exists(select from private.assignments a where a.owner_id=actor and a.plan_id=p.id and a.task_id=i.id)),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('category',a.category,'source_list',a.source_list,
      'completed',exists(select from private.completions c where c.owner_id=actor and c.assignment_id=a.id and not c.reversed),
      'local_date',d.local_date,'original_sequence',a.original_sequence) order by d.local_date desc,a.original_sequence),'[]')
      from private.assignments a join private.plans d on d.owner_id=a.owner_id and d.id=a.plan_id
      where a.owner_id=actor and a.origin='automatic' and d.local_date<today));
end $$;

