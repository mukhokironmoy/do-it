# 03: Board organization and queue management

**What to build:** Organize ordinary work across Boards and Lists with a mouse, keyboard or touchscreen. Covers stories 3 and 7.

**Blocked by:** 01

**Status:** resolved

- [x] Rename and reorder Boards and Lists without changing identities or losing Tasks. Preserve independent queue order after reload.
- [x] Reorder cards and move between Lists by drag or an accessible menu. For cross-board moves choose the destination Board then List. Append by default and preserve existing metadata.
- [x] Support horizontal Board and List navigation with one vertical workspace scroll. Verify focus, keyboard and touch alternatives on desktop and mobile layouts.
- [x] API tests verify atomic moves, invalid destination rejection and safe retry. Browser tests verify persisted order and cancellation without changes.

## Answer

Added owner-serialized, revision-checked organization RPC with atomic destination validation and durable retry receipts. Board/List renames retain identities; ordering is independent for each queue. Ordinary Task moves preserve details, labels and checklist state. New and menu-moved Tasks append unless a position is selected.

Organization dialogs provide Board-then-List selection, position controls, cancellation, failure retry and reload. Pointer handles support mouse/touch movement with horizontal edge scrolling; keyboard/touch users can use the same organization controls. Board and List selectors scroll horizontally; Lists have no independent vertical scrolling.

## Verification

- Typecheck, ESLint and production build passed. Build reports dependency use-client directive warnings.
- Full Playwright suite: 6 passed, 2 live Supabase tests skipped because no disposable live configuration is available. All migrations were applied to fresh PostgreSQL-compatible PGlite databases.
- API checks: stable identities, independent order, atomic rejection of invalid destination/anchor, stale revision rejection, owner access, replay, append and retained metadata.
- Browser checks at 390px with touch and 1280px: Board rename/reorder, List rename/reorder, Task reorder, cross-board move, cancellation then reload, persistence, List focus navigation, no horizontal document overflow, desktop pointer drag and retained completion workflow. Physical-device and live Supabase verification remain environment limitations.

## Review

Reviewed all session changes against base `52f0502` using independent Standards and Spec reviews. Standards: no findings. Spec: fixed Cancel focus restoration, retained organization input during stale-revision recovery, and focus after moving a Task out of its source List. Follow-up Spec review reports no remaining findings. Added regression assertions for Cancel focus, cross-board move focus, concurrent rename recovery and checked checklist preservation. Full suite passed again (6 passed, 2 live-only skips); final focus adjustment passed both browser layouts, typecheck, lint and production build.
