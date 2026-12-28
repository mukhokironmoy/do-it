# 11: Cross-device reliability and Release 1 acceptance

**What to build:** Verify the integrated release candidate and resolve defects before deployment. Cover stories 1–32 with emphasis on 31–32.

**Blocked by:** 09, 10

**Status:** resolved

- [x] Apply migrations to a clean database. Pass type checks, lint, production build, authenticated API tests and browser suites. Record commands and outcomes.
- [x] Map evidence to A01–A14, A18–A19 and A23–A26 plus the five rotation examples. Limit A14 and A18 to Release 1 stored facts and cascades. Record deferred scenarios separately.
- [x] Verify owner isolation, conflicting edits, transaction failure, lost responses, concurrent rollover, refresh and completion. Confirm a second session sees changes on focus or reconnect without reshuffling.
- [x] Run the capture-to-checklist workflow at desktop and mobile sizes, including keyboard and touch alternatives, failed-save recovery, Undo, template changes, postponement and reload.
- [x] Fix release-blocking defects, add regression coverage, rerun affected checks and record remaining limitations. Keep the release blocked if required checks fail.

## Answer

See [Release 1 acceptance evidence](../acceptance.md) for commands, results,
the scenario/story matrix, all five rotation examples and deferred scenarios.
Added explicit A14 two-date completion evidence and independent browser-context
focus/reconnect coverage at 390px touch and 1280px keyboard, including saved order,
completion, exact Undo and reload without reallocation.

Typecheck, lint and production build passed. Latest full suite: 86 passed, 2 live tests
skipped, 0 failed. All ten migrations applied to clean local test databases.

All five ticket criteria are satisfied by the combined local and owner-run live
evidence. The owner reports four live API/browser tests passing and three live
planner contention tests passing, including independent completion sessions,
ensure-today convergence, exact Refresh replay and stale-edit recovery. Guided
manual planning, postponement, capacity, Undo, reload and independent browser
focus synchronization also passed.

Controlled midnight/gap recovery and trusted scheduler interleavings are covered
by the migrated local API suite; live planner contention used the current saved
day. Actual hosted Cron/Vault/HTTP scheduling, production deployment and physical
laptop/phone verification remain ticket 12 work. This resolves ticket 12's ticket
11 dependency, but no deployment or next ticket was started. The owner wants a
separate UI/UX improvement ticket before proceeding to deployment.

## Comments

- 2026-12-27: Claimed ticket 11 after reading the parent specification, PRD,
  glossary and ADRs 0001–0003. Used the two test seams already agreed in the spec.
- 2026-12-27: Local acceptance work recorded in `../acceptance.md`. Changed status
  to ready-for-human for the missing live environment; do not treat skips as passes
  or this ticket as resolved. Stopped after ticket 11.
- 2026-12-28: Owner reports manual live capture/reload/sign-in persistence and two
  passing live API tests. Fixed browser-test assumptions about an empty workspace,
  renamed dialog dismissal and the total hosted-workflow time limit. Local
  regression covers pre-existing Boards and delayed planner synchronization.
  Await live browser rerun and remaining planner concurrency checks; status stays
  ready-for-human. UI/UX redesign and ticket 12 have not been started.
- 2026-12-28: Owner's next live run passed both API tests and the mobile browser
  workflow but failed desktop completion immediately after saving details. A
  latency-injected browser regression reproduced the exact failure. Fixed the
  shared Task editor to await workspace/planner synchronization before reporting
  Saved and enabling Close/completion. Added touch/desktop completion, exact Undo
  and reload regressions. Live rerun remains required.
- 2026-12-28: Review follow-up covers failed synchronization as well as latency:
  propagate refetch errors, preserve the stable save request through recovery and
  clear prior Saved state on every save. Regression checks HTTP 503 recovery,
  unchanged repeat saves, exact request replay and subsequent completion/Undo.
- 2026-12-28: Phase 7 owner-reported rerun passed all four live tests (1.1 minutes):
  desktop/mobile browser capture and completion, closed registration/owner access,
  and independent-session completion/Undo. First criterion checked. Continuing
  guided live planner verification; ticket 12 remains blocked.
- 2026-12-28: Owner confirms Phases 8–10 live manual checks: automatic planning,
  postponement/capacity, completion/Undo, reload and independent browser-session
  focus synchronization with manual order preserved. Preparing three live planner
  contention checks for Phase 11. Current-date live contention is distinguished
  from controlled local midnight recovery and ticket 12 hosted Cron verification.
- 2026-12-28: Added `tests/planner-reliability.spec.ts` with three shared local/live
  API cases for concurrent launches, duplicate Refresh replay and stale competing
  Refresh recovery. Focused 3 passed; full local 86 passed, 2 live tests skipped;
  typecheck/lint passed. Prepared one Phase 11 live command for the owner.
- 2026-12-28: Phase 11 owner-reported live run passed all three planner contention
  tests in 22.3 seconds (7.1s launches, 8.9s duplicate Refresh, 4.2s stale-edit
  recovery). Phase 12 final evidence review complete; all five criteria checked,
  status resolved and progress map updated. Deployment-specific limitations and
  pending UI/UX planning are recorded separately. Stopped after ticket 11.
