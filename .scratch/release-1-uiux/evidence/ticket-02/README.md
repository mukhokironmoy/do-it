# Ticket 02 evidence

Scope: [Boards and shared task management](../../issues/02-boards-task-management.md). Application screenshots use migrated isolated PostgreSQL data through the existing browser transport; they are not prototype screenshots or production fixtures.

## Reproduce

Run `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` and `npm.cmd run build` from the repository root. The visual cases are in `tests/boards-ui-browser.spec.ts`; the local test runner starts Vite and uses bundled Chromium. Test output is under `test-results/`; the reviewed images are copied here with width prefixes.

## Coverage

- `board-management-browser.spec.ts`: source-List capture, map/unmap, Daily List type, allowance/boundary, cancellation and actual cross-Board List movement with retained category and recurrence after reload.
- `boards-ui-browser.spec.ts`: capture at both ends appends, Escape cancellation, repeat entry, width clamping/keyboard resizing/persistence, independent List scrolling, long names, many Boards, metadata, internal overflow, anchored keyboard actions and editor screenshots in both themes at 390, 820, 1280 and 1440 pixels.
- `task-autosave-browser.spec.ts`: editing while a write is pending, confirmed-revision ordering, completion gating, close waiting for newer edits and invalid-title retention.
- `task-reliability-browser.spec.ts`: committed lost-response retries with immutable request IDs, newer edits, invalid intervals, session draft recovery, conflicting views/refetch, explicit overwrite decision, cross-entry capture retry, separate exact five-second Undo and failed recovery through navigation/reload.
- `list-drag-browser.spec.ts`: List drag, Escape cancellation, persisted order, explicit left/right keyboard alternatives, current-draft checklist progress and no automatic parent completion.
- `recurring-autosave-browser.spec.ts`: recurrence conversion response lost after commit; reload and retry preserve the exact occurrence, then save newer input using the confirmed occurrence/revision.
- Existing browser/API suites retain ownership, Board/List/task reordering, cross-type movement warnings and cancellation, dual dates, required subtasks, completion, exact Undo, safe cascade previews, scheduler rotation, rollover, saved plans and slow/failed view reload ordering. Existing selectors were updated for intentional settings/menu placement and description-indicator presentation; persisted-behavior assertions remain.

## Images

For each width (`390`, `820`, `1280`, `1440`), the image set contains:

- `WIDTH-boards-light.png` and `WIDTH-boards-dark.png`: compact capture, long names, card metadata, independent columns and reachable creation controls.
- `WIDTH-menu-light.png` and `WIDTH-menu-dark.png`: actual anchored task actions, keyboard focus and viewport bounds.
- `WIDTH-editor-light.png` and `WIDTH-editor-dark.png`: the actual shared editor, independent dates and properties; mobile fills the viewport, desktop is centered at a maximum 760px.
- `WIDTH-boards-resized.png`: persisted 480px width before resetting the screenshot presentation to 280px. Intentional horizontal Board scrolling can expose part of the next column.

## Validation and review

Fresh pre-change baseline: typecheck and lint passed; **96 passed, 2 skipped** (98 tests). Final validation: typecheck, lint and production build passed; **110 tests passed with 2 live-only skips** (112 tests). Fourteen added acceptance tests preserve the earlier regression matrix. Standards review found one issue and Spec review found two; all were fixed and re-reviewed with no remaining findings. See the ticket Answer for the separate reports and commit range.

The production build retains the existing bundle-size and dependency `use client` warnings. No hosted Supabase lock-contention test or physical-device certification is claimed. Those credential/device gates remain in the integrated/deployment workflow. Task duplication stays omitted under D10 pending the owner's atomic-operation decision; List duplication is not exposed. No later ticket or production deployment is included.
