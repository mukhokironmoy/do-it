# 02: Task details, checklists and completion

**What to build:** Edit and complete ordinary Tasks from Boards with immediate Undo. Covers stories 5, 6, 25, 31–32 and A06, A12.

**Blocked by:** 01

**Status:** resolved

- [x] Open a compact card and edit title, description, reusable colored labels, numerical priority and checklist. Reload and verify the summary and progress.
- [x] Attempting completion with outstanding items opens the checklist. The server rejects bypass attempts. Checking the final item enables explicit parent completion.
- [x] Completing a simple Task removes it from the active queue. Save one effective completion with title, origin Board and List, type, instant and owner-local date. Direct completion creates no assignment.
- [x] Undo the exact completion, restoring the Task and checklist progress. Completing it again succeeds.
- [x] Test simultaneous completion, duplicate retries, stale edits and failed saves through the API. Verify no partial writes or lost input. Exercise completion and Undo in a browser.

## Comments

Implemented owner-scoped Task details, reusable labels, revision-checked edits, atomic completion records, request replay and exact completion Undo. Added API rollback, stale-edit, ownership, duplicate and competing-request checks, plus desktop and touch browser workflows including a lost save response.

Verification: typecheck, lint and production build passed. Full suite: five passed, two live Supabase tests skipped. All migrations apply to clean PGlite databases. Browser tests use Chromium at 390 and 1280 pixels with simulated Auth/HTTP and real PostgreSQL RPC execution. PGlite serializes connections; actual independent-session lock contention remains unverified here. Added a live two-session completion/replay/Undo test for a disposable configured Supabase project. This environment has no Supabase configuration or Docker/CLI available. No other ticket implemented.

## Review

Standards: one finding fixed. Revision recovery preserves edits typed while the request is pending and guards overlapping recovery actions. Browser regression passed.

Spec: three findings fixed. Completion retry survives focus synchronization removing the card; capture acknowledgements survive title edits; shared label colors reject stale conflicting saves. Immutable capture receipts are also backfilled for existing ticket 01 captures before edits become available. Both reviewers rechecked the fixes with no new significant findings.
