create schema private;
create table private.owner (
  id uuid primary key references auth.users,
  singleton boolean unique not null default true check (singleton),
  timezone text not null default 'Asia/Kolkata'
);

-- The request UUID doubles as the permanent identity of the captured item.
create table private.items (
  owner_id uuid not null references private.owner,
  id uuid not null,
  kind text not null check (kind in ('board','regular','ordinary')),
  parent_id uuid,
  parent_kind text generated always as
    (case kind when 'regular' then 'board' when 'ordinary' then 'regular' end) stored,
  title text not null check (length(btrim(title)) between 1 and 250),
  position bigint generated always as identity,
  primary key (owner_id,id),
  unique (owner_id,id,kind),
  check ((kind = 'board') = (parent_id is null)),
  foreign key (owner_id,parent_id,parent_kind) references private.items(owner_id,id,kind)
);

alter table private.owner enable row level security;
alter table private.items enable row level security;
create policy self on private.owner for select to authenticated using (id = auth.uid());
create policy owned on private.items to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

grant usage on schema private to authenticated;
grant select on private.owner, private.items to authenticated;
grant insert (owner_id,id,kind,parent_id,title) on private.items to authenticated;

create function public.workspace() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not exists (select from private.owner where id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(i) - 'owner_id' - 'parent_kind'
    order by position), '[]') from private.items i);
end $$;

create function public.capture(request_id uuid, item_kind text, parent uuid, title text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved private.items%rowtype;
begin
  if not exists (select from private.owner where id = actor) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 0));
  select * into saved from private.items where owner_id = actor and id = request_id;
  if found then
    if (saved.kind,saved.parent_id,saved.title) is distinct from (item_kind,parent,btrim(title)) then
      raise exception 'Request already used';
    end if;
  else
    insert into private.items(owner_id,id,kind,parent_id,title)
      values(actor,request_id,item_kind,parent,btrim(title)) returning * into saved;
  end if;
  return jsonb_build_object('id',saved.id,'revision',saved.position);
end $$;

revoke execute on function public.workspace(), public.capture(uuid,text,uuid,text) from public, anon;
grant execute on function public.workspace(), public.capture(uuid,text,uuid,text) to authenticated;
