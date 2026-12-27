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

Typecheck, lint and production build passed. Full suite: 79 passed, 2 live tests
skipped, 0 failed. All ten migrations applied to clean local test databases.

The release remains blocked. Clean local PGlite migrations and authenticated-role
RPC/browser checks are available; real Supabase Auth/PostgREST/Edge integration
and independent database-session contention are not verified. No live configuration,
credentials, Supabase CLI or Docker were available. The first and third criteria
remain open until those checks run against a provisioned disposable environment.
Physical-device and production verification belong to ticket 12, which remains
blocked by this ticket and was not started.

## Comments

- 2026-12-27: Claimed ticket 11 after reading the parent specification, PRD,
  glossary and ADRs 0001–0003. Used the two test seams already agreed in the spec.
- 2026-12-27: Local acceptance work recorded in `../acceptance.md`. Changed status
  to ready-for-human for the missing live environment; do not treat skips as passes
  or this ticket as resolved. Stopped after ticket 11.
