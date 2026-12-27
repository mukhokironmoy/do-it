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

Initial verification: `npm run typecheck`, `npm run lint`, `npm run build` and `npx playwright test --workers=2` pass. Full suite: 69 passed, two live Supabase tests skipped because provisioned credentials are unavailable. Production build reports existing dependency directive warnings only. Real independent-session lock contention still needs live Supabase configuration. Stopped after ticket 09.

## Standards

Independent review found no actionable documented-standard violations or material baseline smells. Follow-up review of the cascade fix and API regressions found no remaining actionable Standards findings.

## Spec

Independent review found one P2: after a whole List moves to another Board, deleting its original Board could delete a Completion Record while retaining its assignment, making completed work appear pending. Extended the cascade and preview to include assignments linked to affected Completion Records. A failing-then-passing API regression covers that case. Another regression verifies that deleting a former source List preserves an unrelated moved Task's completion and exact Undo while detaching its deleted assignment. All seven data-management API tests pass; typecheck, lint and production build pass. Follow-up Spec review reports no remaining actionable findings or scope creep.

Review totals: Standards 0; Spec 1 P2, fixed and re-reviewed. No remaining actionable findings on either axis.

Final verification after the review fix: typecheck, lint, production build and the full suite pass. `npx playwright test --workers=2`: 71 passed, two live Supabase tests skipped for unavailable credentials. Stopped after ticket 09.
