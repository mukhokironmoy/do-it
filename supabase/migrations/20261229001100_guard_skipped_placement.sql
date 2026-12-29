-- A move must never reactivate the assignment of a skipped mandatory occurrence.
-- Guard the write inside the existing planner transaction so revision checks,
-- receipt replay and rollback retain their established order and semantics.
create function private.guard_skipped_placement() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.disposition='active'
    and exists(select from private.occurrences o where o.owner_id=new.owner_id
      and o.id=new.occurrence_id and o.kind='mandatory' and o.skipped) then
    raise exception 'Skipped mandatory occurrence cannot be moved';
  end if;
  return new;
end $$;
create trigger guard_skipped_placement before update of block_id,disposition
  on private.assignments for each row execute function private.guard_skipped_placement();
revoke all on function private.guard_skipped_placement() from public,anon,authenticated;
