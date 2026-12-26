# 04: Day Templates and manual Daily Tasks

**What to build:** Configure a reusable day or a blank day, then build and complete a saved checklist manually. Covers stories 2, 10, 13–16, 21 and 25.

**Blocked by:** 02

**Status:** resolved

- [x] Create, rename, edit and delete templates. Configure ordered Blocks with category, name, N and optional contextual times. Map each List to zero or one category from either editor.
- [x] Include newly mapped Lists by default unless excluded. Configure selection and order independently of Board layout. Unmapping preserves backlog and past records.
- [x] Resolve date override before weekday default, falling back to blank in the owner timezone. A one-day edit leaves the reusable template unchanged. Deletion clears future references and preserves saved snapshots.
- [x] Add existing Tasks from Boards or the planner to compatible Blocks. Blank days allow custom Blocks and exceptional placement. Prevent duplicate assignments across Blocks.
- [x] Persist one dated plan on concurrent opens. Capture assignment origin separately from display position. Completing or undoing in either view updates the other after synchronization.
- [x] API tests cover precedence, ownership and snapshot persistence. Browser tests cover reload, blank days, template selection and shared card controls at both viewport sizes.

## Comments

Implemented the authenticated planner API, owner-scoped storage and snapshot persistence, category mapping, reusable template and single-day editors, weekday/date selection, manual additions from both views, ordering/movement controls, shared card details and completion/Undo. Template replacement retains compatible pending work and postpones incompatible work. Completion records identify allocated work separately from direct Board completions.

Verification: `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` passed (11 passed, 2 live-only checks skipped). The suite applies every migration to clean isolated PostgreSQL databases. New API cases cover precedence, blank fallback, nested reference validation, snapshots/deletion, exclusions/unmapping, stale revisions, concurrent opens, duplicate prevention, origin/order and completion/Undo. Browser cases run at 390px touch and 1280px desktop and verify reload, template selection, one-day edits, manual Board additions and recovery after a committed day-save response is lost.

Limitations: transport/Auth are emulated in the default browser tests. Independent-session lock contention and actual Supabase Auth/PostgREST require live configuration; PGlite serializes test transactions. Automatic allocation, recurring work, refresh, scheduling and rollover belong to later tickets. Stopped after ticket 04.

Post-commit review: Standards reported no findings. Spec identified two issues: Undo after template replacement could leave an assignment in a removed Block, and Synchronize did not refresh workspace choices. Both are fixed with regression coverage, and spec re-review found no remaining issues. Additional review fixes preserve source origin while evaluating a moved Task's current List and display saved snapshots after template deletion. Undo restores compatible placement or a visible postponed entry when no Block matches.
