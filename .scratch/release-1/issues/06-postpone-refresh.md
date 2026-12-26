# 06: Postponement, refresh and manual overrides

**What to build:** Adjust today's checklist without undoing progress or increasing automatic workload. Covers stories 21–22, 24 and A07–A09.

**Blocked by:** 03, 05

**Status:** resolved

- [x] Postpone removes an ordinary assignment from active Blocks and shows its source under Postponed until Tomorrow. Restore queue precedence next eligible day in relative order.
- [x] With N of three, postpone one of three automatic assignments and refresh twice. Two remain active despite available backlog. Completed work also consumes its original slot.
- [x] Add lower queue entries manually beyond N without changing source order. Move and reorder via touch and keyboard. Preserve the original automatic charge and sequence. Optional times never trigger movement.
- [x] Refresh retains compatible assignments and manual edits, reconciles Board moves and lost eligibility, and fills only genuine vacancies. Identical inputs produce identical results. Device sync alone never reallocates.
- [x] Switch templates, preserve completed history and compatible manual work, postpone incompatible manual work and carry spent capacity across matching Blocks in category order.
- [x] Verify repeated and concurrent refresh through the API and persist the edited order, exclusions and counts through browser reload.

## Comments

- Implemented explicit ordinary postponement, persisted exclusion/source display, next-eligible-day precedence in source queue order, and explicit refresh through the server planner Edge Function. Refresh retains compatible saved placement/order, reconciles Board moves and lost eligibility, fills genuine vacancies and preserves completed/postponed automatic capacity. Original automatic charge and sequence remain unchanged; template replacement maps current spent capacity separately across matching Blocks in category order. Compatible manual work survives; incompatible manual work is postponed.
- Verification: ten ticket-specific API/browser tests, including repeated refresh, concurrent replay, N retention, manual additions beyond N, queue preservation, category capacity on template replacement, completion history, Board moves, optional times, desktop keyboard and mobile touch movement, reload persistence and Edge Function routing. Full suite: 39 passed, two live-only tests skipped. Typecheck, lint and production build pass. All migrations apply to clean isolated PGlite databases.
- Verification boundary: PGlite serializes test transactions. Independent-session lock contention and deployed Edge Function checks require configured Supabase credentials. Recurring postponement and allowances are owned by ticket 07; this ticket verifies ordinary assignments.
- Post-commit review: Standards found no hard violations and one duplicated reconciliation loop, now consolidated. Spec found capacity released from relocated active assignments and cross-date postponement ordering, both fixed with failing-then-passing API regressions. Both reviewers confirmed the fixes. Final full suite: 39 passed, two live-only tests skipped; typecheck and lint pass, production build passed.
