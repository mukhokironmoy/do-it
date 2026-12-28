# 11: Cross-device reliability and Release 1 acceptance

**What to build:** Verify the integrated release candidate and resolve defects before deployment. Cover stories 1–32 with emphasis on 31–32.

**Blocked by:** 09, 10

**Status:** ready-for-human

- [ ] Apply migrations to a clean database. Pass type checks, lint, production build, authenticated API tests and browser suites. Record commands and outcomes.
- [x] Map evidence to A01–A14, A18–A19 and A23–A26 plus the five rotation examples. Limit A14 and A18 to Release 1 stored facts and cascades. Record deferred scenarios separately.
- [ ] Verify owner isolation, conflicting edits, transaction failure, lost responses, concurrent rollover, refresh and completion. Confirm a second session sees changes on focus or reconnect without reshuffling.
- [x] Run the capture-to-checklist workflow at desktop and mobile sizes, including keyboard and touch alternatives, failed-save recovery, Undo, template changes, postponement and reload.
- [x] Fix release-blocking defects, add regression coverage, rerun affected checks and record remaining limitations. Keep the release blocked if required checks fail.

## Answer

See [Release 1 acceptance evidence](../acceptance.md) for commands, results,
the scenario/story matrix, all five rotation examples and deferred scenarios.
Added explicit A14 two-date completion evidence and independent browser-context
focus/reconnect coverage at 390px touch and 1280px keyboard, including saved order,
completion, exact Undo and reload without reallocation.

Typecheck, lint and production build passed. Latest full suite: 83 passed, 2 live tests
skipped, 0 failed. All ten migrations applied to clean local test databases.

The release remains blocked. The owner has now provisioned a disposable live
Supabase project and reports both live API tests passing, including independent
completion sessions. Live browser checks need rerunning after the test and save-flow fixes
described in the acceptance report. Independent rollover/Refresh contention still
needs live verification. The first and third criteria remain open until the
remaining checks pass.
Physical-device and production verification belong to ticket 12, which remains
blocked by this ticket and was not started.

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
