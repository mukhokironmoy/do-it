# 02: Boards and shared task management

**Type:** implementation

**Blocked by:** 01

**Status:** resolved

## What to build

Use [spec](../spec.md), [UI/UX §§5–6, 12–14](../../../docs/UI-UX.md), [prototype](../../../docs/prototype.html) and original feedback. Relevant files: `src/Boards.tsx`, `src/Task.tsx`, `src/TaskDates.tsx`, `src/Organization.tsx`, `src/DeleteItem.tsx`, `src/api.ts`. Reuse capture, organize, change_task, exact Undo, task_details and safe deletion operations; keep authoritative data and recurrence/date warnings.

- Boards: compact scrollable board selector + sidebar shortcuts, selected Board header and accessible Add List/New Board controls outside overflow. Put organization actions in anchored contexts/settings. Workspaces extend to bottom; per-list resize/persist/clamp and independent vertical scrolling, horizontal board scrolling. Headers show name/count, Regular/Daily and category or Unmapped; preserve daily allowance and cycle boundary settings, no fake habit badge. Keep working board/list create, rename, reorder, configured mapping/type and safe delete. Verify existing organization RPC for cross-board List move before exposing; preserve origin/history and compatible metadata. Accessible movement alternatives for pointer/touch/keyboard.
- Compact capture top AND bottom in each list; title-only, Enter submits/appends regardless of entry placement, Escape cancels, rapid repeat, retry preserves text/UUID, prevents duplicate submission; add controls reachable even when many lists/boards. Shared Add Task path chooses source list (board context). No duplicate writes on failed response.
- Shared task cards/rows with title, completion, named coloured label chips, optional priority, description indicator only, checklist progress, independent dual dates and mandatory/rotational indicators; persistent task menu on touch, hover/focus on desktop without shifts. Context actions reuse existing movement, move-to-top/bottom, edit, delete, placement and completion operations; maintain date/recurrence conversion warnings. Keep source data, task identity and actual occurrence, not cloned client state.
- Centered editor desktop (max ~760px per spec), full-screen mobile; title/description/subtasks and properties, source and date/occurrence context, labels, priority, recurrence kind and independent deadline/commitment fields. Preserve editing definition versus occurrence progress. Completion blocked on incomplete required subtasks; last checkbox does not auto-complete parent. Support existing move/delete confirmation and error/retry paths.
- Autosave replaces explicit Save for valid task edits. Use coalesced/debounced valid draft, serialize per task, immutable in-flight payload and stable idempotency key for retry, advance revision from confirmed response and distinguish newer user edits from sent payload. Do not overwrite unsent input on refetch or auto-resolve revision conflict with last-write-wins. Validate title and complete time intervals; do not save incomplete invalid fields. Show Saving/Saved/Failed/conflict with retry/reload and explicit overwrite only where existing contract supports it. Close/Escape/route change/completion must not discard dirty or unconfirmed changes; flush safely or retain recoverable draft and gate completion on confirmed valid revision. Do not lose previously tested slow-reload completion behavior.
- Completion: ordinary leaves active queue; completed daily occurrence in collapsible section (today/cycle state as supported, not definition removal); Undo toast 5 seconds from confirmed completion, target exact completion ID, separate independent toasts for rapid completions; pending/failed Undo remains recoverable and does not disappear merely because timer elapsed. Do not impose new server expiry; preserve existing completion recovery.
- Duplication: follow decision register in [spec](../spec.md); no fake action or unapproved multi-step partial write. Do not add List duplication. Keep current safe cascade confirmation; not later history preservation.

## Acceptance

- [x] Create/rename/select/reorder Boards and Lists, map/unmap, configure type/allowance/boundary, move tasks across Lists/Boards (with warnings), validate supported List movement, cancel delete/convert (no change), and confirm delete with actual preview. Verify persisted state on reload and no accidental queue reorder on capture.
- [x] Capture from either end, repeatedly and under failed/lost response; entries append exactly once, failure draft remains. Resizing and independent scrolling persist, dragging across lists works and menu/keyboard/touch alternative is available; long names/cards wrap, controls stay reachable.
- [x] Both themes and mobile full-screen editor visually verified; card metadata accurate; context menu reachable with pointer, keyboard and touch.
- [x] Write browser tests for autosave fast consecutive edits, pending save + close/complete, invalid title/window, lost response retry, stale revision/conflict and two views reloading; existing completion/checklist/date/recurrence tests still pass. No new occurrence on retry, no outdated revision used.
- [x] Complete regular and recurring work, verify exact 5-second Undo UI, independent completion/Undo incl. slow or failed recovery, no lost progress and correct state after refresh/reload. Completed daily definitions remain.
- [x] Run typecheck, lint and targeted board/organization/completion/data-management/save-completion browser/API suites; record evidence and unresolved conditional issues; do not resolve on a functional regression.

## Comments

- 2026-12-28: Claimed ticket 02 after confirming 01 is resolved and the current branch is clean. Read the milestone spec/map, UI/UX, prototype, glossary, ADRs and local tracker workflow. Fresh baseline: typecheck/lint passed; 96 tests passed, 2 live-only tests skipped.
- 2026-12-28: Owner confirmed the existing Playwright browser and API/RPC interfaces as the TDD seams. New autosave and dual-capture checks failed before implementation, then passed. The final review fixed point is `f30e7d139c8997dbb75c090e14b6ae50f3659779`.

- 2026-12-28: Final validation passed: typecheck, lint, build and 110 tests; 2 hosted-only tests skipped. All three review findings were fixed and re-reviewed with no remaining findings. Resolved 02 and stopped; no later ticket or production deployment started.

## Answer

Resolved after final validation and the implement skill's post-commit two-axis review. All acceptance checks below are complete; conditional release limits are recorded explicitly.

### Changes

- Compact scrollable Board selection and selected-Board header; New Board/Add List remain outside horizontal overflow. Creation fields open only when requested. Existing sidebar shortcuts continue to work.
- Independently scrolling Lists extend to the workspace bottom, with persistent/clamped 220–480px edge resizing by pointer or keyboard. Headers show active count, Regular/Daily and the actual shared category or Unmapped. List settings retain allowance, cycle boundary, conversion warnings, mapping and safe deletion. Verified existing `organize` RPC support before exposing cross-Board List movement; no migration or new API was added.
- Shared title-only capture at both ends and in the source-List Add Task dialog. Both entry points share the pending request lock and tab-local draft. Enter appends; Escape clears an unsubmitted draft. An unconfirmed request retains its text/UUID and locks its immutable payload for retry, including after reload.
- Shared cards retain actual Task/occurrence identity, required-checklist completion, colored named labels, priority, progress, dual dates and recurrence. Description becomes an indicator. Anchored action panels support pointer, touch, keyboard navigation and viewport clamping; existing movement/placement/settings and safe deletion remain available. Task drag retains both date-loss and recurrence-loss warnings.
- Centered 760px desktop editor and full-screen mobile editor, with source/category/occurrence context, main content and expandable properties. Long titles wrap and subtasks retain accessible checkboxes. Header completion and close controls and save feedback remain reachable.
- Coalesced valid autosave serializes writes, preserves immutable in-flight input and stable retry IDs, advances confirmed revisions/occurrences and retains newer input. Invalid titles/windows do not save. Refetch does not replace a draft. Conflict recovery requires an explicit overwrite decision or saved-details reload. Close/Escape waits safely; account-scoped session drafts recover navigation/reload failures. Existing slow/failed view-reload completion ordering remains protected.
- Separate completion notices begin five seconds at confirmed completion and target exact completion IDs. Shared feedback survives route changes. Pending/failed Undo is retained beyond expiry and through reload with its original request ID. Completed recurring definitions remain in a collapsible section, reflecting API-provided today/cycle state.
- Fourteen new browser acceptance tests use the existing migrated database transport. Existing tests were adjusted for menus/settings and description indicators while retaining persistence, security and planning assertions. No ticket 03 layout/planner work or production deployment was started.

### Acceptance evidence

| Check | Evidence |
| --- | --- |
| Board/List lifecycle and persistence | Existing `browser.spec.ts`, `organization.spec.ts`, `daily.spec.ts`, `data-management.spec.ts`; new `board-management-browser.spec.ts` exercises map/unmap, type/allowance/boundary, shared capture, canceled and confirmed List movement and reload at 390/1280px. Existing conversion and deletion suites still verify warnings, actual previews, cancellation, origin and metadata. |
| Capture, queues and workspace | `boards-ui-browser.spec.ts` verifies both-end append order, repeat input, Escape, resize bounds/persistence, independently scrolling populated Lists, long names, many Boards, reachable controls and no body horizontal overflow. `task-reliability-browser.spec.ts` verifies cross-entry replay after a committed lost response. Existing pointer drag and touch/keyboard organization paths remain. |
| Cards, menus and themes | Real application screenshots cover Boards, anchored menus and editors in Light/Dark at 390, 820, 1280 and 1440px. Tests assert metadata, description-indicator-only presentation, menu keyboard focus and viewport bounds, desktop width and full-screen mobile dimensions. See [evidence index](../evidence/ticket-02/README.md). |
| Autosave and completion gates | `task-autosave-browser.spec.ts`, `task-reliability-browser.spec.ts`, `recurring-autosave-browser.spec.ts` and existing `save-completion-browser.spec.ts` cover consecutive/pending edits, close/complete gating, invalid title/window, immutable lost-response replay, stale views/refetch, explicit conflict recovery, reload recovery, exact occurrence identity and slow/failed refetch ordering. |
| Completion and Undo | Existing completion/daily/schedule/planner/rotation API and browser suites, plus the exact 4,999ms/5,000ms boundary test with independent notices and failed Undo through navigation/reload. Ordinary work leaves the queue; recurring definitions/progress remain authoritative after refresh. |
| Final checks and review | Typecheck, lint and build passed; final full suite: 110 passed, 2 live-only skips (112 discovered). Twenty-eight reviewed application screenshots are indexed. Final Standards and Spec re-reviews report no remaining findings. |

### Decisions and limits

Task duplication remains omitted under D10 until the owner approves a narrow atomic operation. List duplication is not exposed. This follows the milestone's safe baseline and is not a fake or partial-write action. Existing deletion cascade, automatic charge/sequence, N/allowance, reconciliation, rollover and ownership contracts are unchanged.

Two hosted Supabase tests need live credentials and remain skipped locally. No physical-device or production-deployment verification is claimed. These remain separate integrated/deployment gates; they do not authorize starting another ticket.

### Initial code review and fixes

Review of implementation commit `2e8f09a` against fixed point `f30e7d139c8997dbb75c090e14b6ae50f3659779` ran Standards and Spec in separate fresh agents.

#### Standards

- P2: moving a List between Boards removed its settings trigger without a meaningful focus destination (UI/UX sections 3.5 and 12.3). Reproduced by a failing browser assertion at 390/1280px. Extended the existing destination/Boards-heading fallback to List moves; both checks now pass. No material judgement-call smells were reported.

#### Spec

- P2: List drag reordering was missing (UI/UX section 5.2). Added shared pointer drag handling for Lists and tasks, persisted List insertion/end targets, cancellation and explicit left/right settings alternatives using the existing organization RPC.
- P3: editor checklist progress was missing (UI/UX section 6.2). Added a current-draft checked/total count; the browser check failed before this change and now verifies 0/2, 1/2 and 2/2 without automatic parent completion.

Focused verification after fixes: typecheck/lint passed; nine Board/editor/menu/task-drag/List-drag/organization browser checks passed. Final regression and reviewer confirmations are recorded below.

### Final validation

- `npm.cmd run typecheck`: passed.
- `npm.cmd run lint`: passed.
- `npm.cmd test`: **110 passed, 2 skipped**, 112 discovered, approximately 2.1 minutes. The two skips are the existing credential-dependent Supabase tests. The 14 added browser tests account for the increase from the fresh 96-pass baseline.
- `npm.cmd run build`: passed; existing bundle-size and dependency `use client` warnings remain.
- `git diff --check`: passed.
- Final real-application visual set: **28 screenshots** across 390, 820, 1280 and 1440px, Light/Dark, Boards, anchored menus, resized Lists and mobile/desktop editors. Reviewed long titles, named colored labels, independent dates, checklist controls/counts, creation reachability and intentional internal scrolling.
- Review-fix browser tests proved red before green: cross-Board List focus, missing List pointer drag, and missing editor checklist count. The final List test also verifies Escape cancellation, persisted drag order, left/right keyboard alternatives, current-draft progress and explicit parent completion.

### Final code review

The reviewers checked all application/test changes in `f30e7d139c8997dbb75c090e14b6ae50f3659779..1cdaa21`, including implementation `2e8f09a` and fix `1cdaa21`.

#### Standards

Standards re-review: **no remaining findings**. The List-move focus fallback is fixed and covered at 390/1280px. The shared DragHandle and List alternatives introduce no actionable documented violations or baseline smells. Review was read-only.

#### Spec

Spec re-review: **both findings closed; no remaining concrete findings or scope creep**. Lists now support persisted pointer drag, Escape cancellation and left/right movement. The editor reports checked/total progress from the current draft. Review was read-only.

Review totals: **Standards 1 fixed (P2), 0 open; Spec 2 fixed (worst P2), 0 open**.

No remaining blocker for ticket 02. D10 duplication stays omitted under the approved safe baseline. Hosted/physical-device release gates are unclaimed. Work stops after 02; tickets 03/04 and production deployment require the owner's explicit next instruction.
