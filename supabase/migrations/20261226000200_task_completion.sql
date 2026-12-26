alter table private.items
  add column description text not null default '',
  add column priority numeric not null default 0 check (priority::text not in ('NaN','Infinity','-Infinity')),
  add column checklist jsonb not null default '[]',
  add column revision bigint not null default 0,
  add column completion_id uuid;

create table private.labels (
  owner_id uuid not null references private.owner,
  name text not null check (length(btrim(name)) between 1 and 80),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  revision bigint not null default 0,
  primary key(owner_id,name)
);
create table private.task_labels (
  owner_id uuid not null,
  task_id uuid not null,
  name text not null,
  primary key(owner_id,task_id,name),
  foreign key(owner_id,task_id) references private.items(owner_id,id),
  foreign key(owner_id,name) references private.labels(owner_id,name)
);
create table private.completions (
  owner_id uuid not null,
  id uuid not null,
  task_id uuid not null,
  title text not null,
  board text not null,
  list text not null,
  board_id uuid not null,
  list_id uuid not null,
  type text not null check(type = 'ordinary'),
  instant timestamptz not null,
  local_date date not null,
  assignment_id uuid check(assignment_id is null),
  reversed boolean not null default false,
  primary key(owner_id,id),
  foreign key(owner_id,task_id) references private.items(owner_id,id)
);
create unique index one_effective_completion on private.completions(owner_id,task_id) where not reversed;
create table private.task_requests (
  owner_id uuid not null references private.owner,
  id uuid not null,
  input jsonb not null,
  result jsonb not null,
  primary key(owner_id,id)
);
-- Ticket 01 allowed capture but no edits. Preserve its original acknowledgements
-- before enabling title changes, including retries still pending at deployment.
insert into private.task_requests(owner_id,id,input,result)
  select owner_id,id,
    jsonb_build_object('action','capture','kind',kind,'parent',parent_id,'title',title),
    jsonb_build_object('id',id,'revision',position)
  from private.items;
-- No direct writes to task state or mutation receipts. RPCs validate owner and lock
-- that owner's mutations before changing related records in one transaction.
alter table private.labels enable row level security;
alter table private.task_labels enable row level security;
alter table private.completions enable row level security;
alter table private.task_requests enable row level security;

create function public.task_details(input jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result jsonb;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  select to_jsonb(i) - 'owner_id' - 'parent_kind' || jsonb_build_object(
    'labels', (select coalesce(jsonb_agg(jsonb_build_object('name',l.name,'color',l.color,'revision',l.revision) order by l.name),'[]') from private.task_labels tl join private.labels l using(owner_id,name) where tl.owner_id=actor and tl.task_id=i.id),
    'available_labels',(select coalesce(jsonb_agg(jsonb_build_object('name',name,'color',color,'revision',revision) order by name),'[]') from private.labels where owner_id=actor),
    'completion',(select to_jsonb(c)-'owner_id' from private.completions c where c.owner_id=actor and c.id=i.completion_id)
  ) into result from private.items i where i.owner_id=actor and i.id=(input->>'id')::uuid and i.kind='ordinary';
  if result is null then raise exception 'Task unavailable'; end if;
  return result;
end $$;

create function public.change_task(input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); task private.items%rowtype;
  receipt private.task_requests%rowtype; entry jsonb; saved jsonb;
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
  if action='undo' then
    if task.completion_id is null or task.completion_id <> (input->>'completion_id')::uuid or input->>'completion_id' is null then raise exception 'Completion unavailable'; end if;
    update private.completions set reversed=true where owner_id=actor and id=task.completion_id;
    update private.items set completion_id=null,revision=revision+1 where owner_id=actor and id=task.id;
  else
    if task.completion_id is not null or (input->>'revision')::bigint is distinct from task.revision then
      raise exception 'Conflict: reload current Task' using errcode='40001', detail=public.task_details(jsonb_build_object('id',task.id))::text;
    end if;
    if action='edit' then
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
        checklist=input->'checklist', revision=revision+1 where owner_id=actor and id=task.id;
      delete from private.task_labels where owner_id=actor and task_id=task.id;
      for entry in select value from jsonb_array_elements(input->'labels') loop
        insert into private.labels(owner_id,name,color) values(actor,btrim(entry->>'name'),entry->>'color')
          on conflict(owner_id,name) do update set color=excluded.color, revision=private.labels.revision+1
            where private.labels.color<>excluded.color;
        insert into private.task_labels values(actor,task.id,btrim(entry->>'name'));
      end loop;
    elsif action='complete' then
      if exists(select from jsonb_array_elements(task.checklist) e where not (e->>'checked')::boolean) then raise exception 'Finish the checklist first'; end if;
      insert into private.completions(owner_id,id,task_id,title,board,list,board_id,list_id,type,instant,local_date)
        select actor,request,task.id,task.title,b.title,l.title,b.id,l.id,'ordinary',at_time,(at_time at time zone o.timezone)::date
        from private.items l join private.items b on b.owner_id=l.owner_id and b.id=l.parent_id join private.owner o on o.id=actor
        where l.owner_id=actor and l.id=task.parent_id;
      update private.items set completion_id=request,revision=revision+1 where owner_id=actor and id=task.id;
    else raise exception 'Unknown action'; end if;
  end if;
  saved := public.task_details(jsonb_build_object('id',task.id));
  insert into private.task_requests values(actor,request,input,saved);
  return saved;
end $$;

create or replace function public.workspace() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not exists(select from private.owner where id=auth.uid()) then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(to_jsonb(i)-'owner_id'-'parent_kind' ||
    case when i.kind='ordinary' then jsonb_build_object('labels',public.task_details(jsonb_build_object('id',i.id))->'labels') else '{}'::jsonb end
    order by position),'[]') from private.items i where completion_id is null);
end $$;
revoke all on function public.task_details(jsonb),public.change_task(jsonb) from public,anon;
grant execute on function public.task_details(jsonb),public.change_task(jsonb) to authenticated;

-- Capture acknowledgements must survive later title edits, including a retry
-- from another device whose original creation response was lost.
create or replace function public.capture(request_id uuid, item_kind text, parent uuid, title text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid(); saved private.items%rowtype;
  receipt private.task_requests%rowtype;
  payload jsonb := jsonb_build_object('action','capture','kind',item_kind,'parent',parent,'title',btrim(title));
  result jsonb;
begin
  if not exists(select from private.owner where id=actor) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  select * into receipt from private.task_requests where owner_id=actor and id=request_id;
  if found then
    if receipt.input <> payload then raise exception 'Request already used'; end if;
    return receipt.result;
  end if;
  select * into saved from private.items where owner_id=actor and id=request_id;
  if found then
    if (saved.kind,saved.parent_id,saved.title) is distinct from (item_kind,parent,btrim(title)) then raise exception 'Request already used'; end if;
  else
    insert into private.items(owner_id,id,kind,parent_id,title) values(actor,request_id,item_kind,parent,btrim(title)) returning * into saved;
  end if;
  result := jsonb_build_object('id',saved.id,'revision',saved.position);
  insert into private.task_requests values(actor,request_id,payload,result);
  return result;
end $$;
