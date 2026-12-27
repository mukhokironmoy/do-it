# 09: Safe deletion and cross-type task management

**What to build:** Move or permanently remove work while protecting unrelated data and history. Stories 8–9 and A13, A18, A25.

**Blocked by:** 07, 08

**Status:** resolved

- [x] Confirm permanent Task, List and Board deletion with descendant counts and history impact. Distinguish recurring definition deletion from occurrence Undo. Cancellation leaves all state intact.
- [x] Atomically remove owned descendants, affected assignments, occurrences, completions and scheduling references. Repair rotation starts and template eligibility. Refresh may fill freed slots. Preserve unrelated history.
- [x] Allow dates only on ordinary Tasks. Show dates that would be removed before a dated Regular-to-Daily move. Cancel preserves them and confirm converts to rotational by default.
- [x] Verify Daily-to-Regular warning, Daily-to-Daily preservation, retained compatible metadata and unchanged historical origin. Reconcile incompatible pending placement on refresh.
- [x] Test rollback, retry and foreign-owner rejection via the API. Exercise confirmation and cancellation on desktop and mobile.

## Comments

Implemented an owner-scoped, serialized `manage_data` API with read-only impact previews and explicit permanent-deletion confirmation. Confirmation compares both the workspace revision and the displayed impact; stale review is rejected. The transaction removes owned descendants, affected assignments, recurring occurrences, Completion Records, label links and category mappings, and cleans reusable template eligibility. Schedule entries derive from surviving Tasks. Saved plan snapshots remain historical facts; rotation derives from surviving assignments/completions. Explicit Refresh fills freed capacity without synchronization refilling it automatically. Request receipts survive deletion for safe retry.

Deletion dialogs show counts including completed descendants, history impact and the distinction between deleting a recurring definition and Undo. Move warnings now list the actual Deadline, optional due time and Scheduled Commitment removed on confirmation. Existing server conversion and refresh behavior is covered by additional API regressions for cancellation, compatible metadata/checklist progress, Daily-to-Daily preservation, historical origin and incompatible placement.

Verified on freshly migrated isolated PostgreSQL databases through authenticated API calls: Task/List/Board cascades, recurring history, schedule cleanup, unrelated history preservation, stale confirmation, foreign-user/anonymous rejection, identical retry, changed-request rejection and rollback after an injected storage failure partway through deletion. Desktop (1280) and mobile touch (390) workflows cover confirmation/cancellation for all three deletion levels, exact date-loss warnings, recurrence-loss warnings and persistence after reload.

`npm run typecheck`, `npm run lint`, `npm run build` and `npx playwright test --workers=2` pass. Full suite: 69 passed, two live Supabase tests skipped because provisioned credentials are unavailable. Production build reports existing dependency directive warnings only. Real independent-session lock contention still needs live Supabase configuration. Required post-commit review follows. Stopped after ticket 09.
