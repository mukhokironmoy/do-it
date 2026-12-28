# do-it. — User Interface & User Experience Specification

**Version:** 1.0  
**Date:** 2026-12-28  
**Status:** Approved design baseline; implementation scope subject to repository audit  
**Intended repository path:** `docs/UI-UX.md`  
**Visual companion:** [Interactive prototype](design/prototype.html)  
**Audience:** Product owner, frontend implementer, backend implementer and reviewers

## 1. Purpose, authority and release boundaries

### 1.1 Purpose

do-it is a private, desktop-first, responsive personal productivity workspace that connects task queues, a saved daily execution plan, scheduled commitments, habit tracking and completion history. The application must feel like a compact, polished product rather than an administrative UI for testing scheduling functions.

This document consolidates the owner's approved design decisions across application shell, Boards, cards and editors, Daily Tasks, templates, overview, Habit Streaks, Calendar, Completed Tasks and the visual system. The interactive HTML prototype is the approved visual baseline. It is not a production implementation or a source of scheduler algorithms.

### 1.2 Sources and interpretation

1. The original PRD, glossary, ADRs and applicable release specification govern business rules and persisted data.
2. This document governs the approved visual structure, navigation, interaction design and planned UX.
3. The approved `docs/design/prototype.html` demonstrates layout, styling, representative interactions and sample data. Its local allocator, simplified recurrence, simulated history, fixed demo date and local storage are not production contracts.
4. The more recent owner-approved UX decisions supersede earlier visual arrangements, e.g. quick capture at both ends of a list and the mobile overview drawer. They do not silently supersede tested business invariants or authorize scope expansion.
5. When an approved design exposes a capability that differs from the currently shipped release's semantics or requires a new backend operation, the implementer must preserve existing behavior and raise an explicit product decision before implementing the change. See §13.

**Source audit:** `release-1/spec.md`, `release-1/map.md`, `release-1/acceptance.md` and the owner's `to-be-fixed.md` in the supplied project documentation dump were consulted. The live repository, current component tree, actual schema and test files have not yet been audited. The original PRD/ADRs are referenced by the release spec but were not supplied separately in that dump.

### 1.3 Scope legend

- **R1:** Intended corrective UX for existing Release 1 capability, before deployment ticket 12. Includes integration, responsive presentation and regression protection. Exact ticket sizing follows a code audit.
- **LATER:** Approved design for a later release; do not implement functional UI or production routes yet.
- **DECISION:** Approved UX intent that needs a compatibility check, a clarified semantic rule or explicit scope authorization. Do not infer a schema/API change from the prototype.

| Area | Scope |
|---|---|
| Application shell, navigation, shared components, visual tokens, mobile web and settings for implemented presentation preferences | R1 |
| Boards, Lists, task editor, safe task lifecycle, regular and Daily List management | R1 |
| Daily Tasks, saved dated plan, template editor, manual additions, reorder, movement, postpone, skip, Refresh, Schedule for Today, overdue and Missed states | R1 |
| Daily overview layout and existing schedule/postponement sections | R1 |
| Some new interactions: duplication, restore postponed work, temporary-block extensions, N/template reconciliation changes, width persistence where absent | DECISION; check existing support and estimate before committing |
| Needs Attention (including unmapped/neglected work), Upcoming — Next 7 Days | LATER |
| Habit Streaks and habit configuration | LATER |
| Full Calendar page | LATER |
| Completed Tasks history browser, historical corrections and reopen | LATER; immediate Undo and saved daily-plan history are R1 |
| Reminders, native Android app, widgets, export/backup and offline-write support | LATER |

There is no requirement to ship placeholder tabs whose actions do not work. The full-product navigation appears in the design reference; the production R1 navigation exposes only implemented destinations. An optional disabled/coming-soon indication requires owner approval. Do not claim that deferred pages are delivered.

Ticket 11 functional acceptance was recorded as resolved in the supplied dump (86 passing local tests and owner-reported targeted live/manual evidence). Production readiness has not been established. Ticket 12 remains deployment, including hosted scheduling, route persistence and physical laptop/phone checks. The UI/UX corrective milestone must precede it; existing ticket numbers need not be renumbered.

## 2. Product experience and terminology

### 2.1 Design principles

- Prioritize executing work, quickly capturing tasks and making intentional changes to a daily plan.
- Make routine work compact and recognizable. Avoid oversized cards, gradients, decorative illustrations, unnecessary statistics and large whitespace.
- Keep advanced actions nearby but out of the main content until required.
- Use the same terminology and task details across views; task changes are synchronized through shared data, not duplicated UI state.
- Distinguish a task definition from its dated assignment, occurrence and completion record. A visual row must not imply that these are interchangeable.
- Flexible work remains flexible. Optional block time labels are descriptive; they do not reserve calendar time or trigger automatic movement.
- Present destructive actions, recurrence conversions, scheduling impact and failed saves explicitly.

### 2.2 Terms

| Term | Meaning |
|---|---|
| Board | Named collection of Lists. |
| List | Ordered task queue; Regular or Daily; optionally mapped to a stable Block Category. |
| Ordinary/regular task | One-off work that exits the active queue on completion. |
| Mandatory Daily activity | Reusable activity that has one occurrence per owner-local day. A task marked Add daily is represented according to the existing recurrence model. |
| Rotational Daily activity | Reusable activity selected within a Daily List's allowance and cycle rules; unfinished occurrence progress can carry across days. It is not an ordinary task or a mandatory daily task. |
| Block Category | Shared identity used for List mapping across templates; its name is not its identity. |
| Day Template | Reusable ordered block configuration, List eligibility/order and weekday defaults. Multiple blocks or templates can refer to a shared category. |
| Daily Plan | Server-authoritative saved snapshot for a local date containing dated blocks, assignments, dispositions and relevant commitments. |
| Assignment | A task/occurrence placed into a particular dated plan; includes original automatic charge, sequence and current display location. |
| N | Automatic ordinary/rotational workload target for a block; mandatory daily work and manual extras do not consume N. |
| Scheduled Commitment | A dated start/end interval for an ordinary task. |
| Deadline | A due date, optionally including a due time. An ordinary task can have a deadline and a commitment simultaneously. |
| Completion | Dated record of successfully finished work; independent from a task definition's lifecycle. |

## 3. Visual system and component standards

### 3.1 Direction

Use an original neutral workspace design informed by compact task-management and Kanban interaction patterns. The visual companion demonstrates the intended distinct appearance; do not copy an existing proprietary application's interface pixel-for-pixel.

Light, Dark and System modes are supported. Default application accent is muted blue; presets are user-selectable. The user may choose blue, green or purple without changing board, label or habit colors.

### 3.2 Color tokens

The following approved palette is a starting point for semantic CSS tokens. Contrast-sensitive foregrounds, focus treatments and disabled states may require adjustment. Preserve the visual character while ensuring WCAG 2.2 AA contrast; do not use color as the only state indicator.

| Token | Light | Dark |
|---|---|---|
| background | #F7F8FA | #18191C |
| surface / card | #FFFFFF | #222429 |
| sidebar | #EFF1F4 | #1D1F23 |
| primary text | #252932 | #E8E9ED |
| secondary text | #737985 | #9CA1AC |
| border | #DFE3E8 | #363941 |
| primary accent (default) | #5675B9 | #5675B9, or contrast-adjusted variant |
| success reference | #659C7D | contrast-adjusted |
| warning reference | #C2944F | contrast-adjusted |
| danger reference | #C66B6B | contrast-adjusted |

Accent presets: blue #5675B9; green #568875; purple #8270B8. Derive appropriate hover, active, selected, focus, subtle background and on-accent text variants for both themes. Semantic colors indicate completion, attention, error and destructive actions consistently.

Example light label tokens (name / background / text): Development #DCE6F5 / #405B80; Health #DCEDE2 / #42664E; Priority #F2E3CC / #806437; Study #E7DEF3 / #685482; Urgent #F2DCDC / #934D4D; Personal #F0DDE7 / #925671; General #E5E7EB / #555C66. Use existing reusable owner-wide labels; these examples are not a fixed mandatory set. Dark variants must maintain text contrast.

### 3.3 Typography

Use Inter with system sans-serif fallbacks; load a local/self-hosted font where practical. Use proportional text, tabular numbers for counts and readable line height. Do not clip long titles.

| Element | Size | Weight |
|---|---:|---:|
| Page title | 24px | 600 |
| Dialog title | 20px | 600 |
| Block/List heading | 16px | 600 |
| Task title | 14px | 500 |
| Body | 14px | 400 |
| Buttons | 13px | 500 |
| Metadata | 12px | 400 |
| Compact labels | 11–12px | 500 |

Use compact, consistent line icons; accessible names and tooltips must explain icon-only controls. Icons for repeat, check, calendar, warning, description and subtasks must be distinct.

### 3.4 Spacing and dimensions

Use a 4px spacing grid: 4px icon gaps, 8px compact padding, 12px cards and list gaps, 16px component spacing, 24px page spacing, 32px larger separation, 48px major separation. Subtle borders, minimal shadows and moderate radii.

| Element | Desktop target |
|---|---:|
| Expanded left sidebar | 240px |
| Collapsed left sidebar | 56px |
| Page header | 56px height |
| Daily overview | 320px default; resizable 260–480px |
| Board List | 280px default; resizable 220–480px |
| Board List gap | 12px |
| Compact daily row | minimum 40px height |
| Board task card | minimum 44px height |
| Standard desktop button | 32px height |
| Task editor modal | max 760px wide |
| Card radius | 6px |
| Dialog radius | 12px |

These are target CSS dimensions, not screenshot pixel coordinates. Maintain readable workspace width; allow horizontal scrolling where intentional. Never shrink board columns to fit all lists or compress the mobile interface to desktop density.

### 3.5 Shared component library

Reusable components: application shell, nav item, page header, button variants (primary, secondary, ghost, danger, icon), inputs/select/date picker/numeric text input, checkbox/completion control, chips, task card and compact task row, task details editor, subtask list, progress bar, collapsible section, dialog, menu, drawer, toast, loading/empty/error states, confirmation and resizer.

- Display only configured card properties. Reserve necessary action space so hover/focus does not cause text layout to jump.
- Context menus are anchored to their control, stay within the viewport and can be navigated by keyboard. On mobile the menu trigger is persistently visible.
- Modal dialog supports Escape, accessible title, focus containment, sensible initial focus and focus return. Do not dismiss a confirmation or unsaved explicit-edit form in a way that silently commits changes.
- Drag states: dragged item, valid drop highlight, insertion placeholder, invalid destination, cancellation. Provide matching non-drag controls for all reorder/move operations.
- Completion control differs from card selection. Clicking completion must not accidentally open the editor except when incomplete subtasks intentionally require attention.
- Provide a meaningful skeleton or loading state; distinguish no data, all caught up, no search results and request failure. Retry on errors. Preserve existing data where safe during refetch.

## 4. Application shell, navigation and responsive behavior

### 4.1 Desktop shell (R1)

The application opens directly into today's saved Daily Tasks view after authentication. A persistent collapsible left sidebar includes do-it branding, primary workspace navigation and board shortcuts. Settings and account/sign-out actions remain reachable; sign-in uses the existing private owner authentication, not a new mock login.

Full-product order: Daily Tasks, Boards, Calendar, Habit Streaks, Completed Tasks; board shortcuts under My Boards; New Board and Settings. In R1 omit deferred navigation/routes unless separately approved.

- Expanded sidebar shows text and icons; collapsed sidebar shows icons with accessible names/tooltips. Navigation selection is apparent.
- Board shortcuts lead directly to that board. Boards page separately provides a selector; both are available on desktop.
- Main header displays the current page and relevant primary actions. Avoid a top navigation ribbon. A global Add Task action is available where meaningful, using the shared creation flow.
- Main workspace scrolls independently of navigation. Daily overview is a separate right panel, not a second navigation sidebar.
- Persist user-selected widths, expanded/collapsed panels, layout choices and relevant section expansion preferences across sessions. Use safe defaults on first visit and clamp invalid stored values. Decide persistence mechanism in the implementation audit; no demo local-storage scheme is mandated.

### 4.2 Responsive behavior

| Width (starting breakpoint) | Presentation |
|---|---|
| ≥1440px | Full desktop |
| 1024–1439px | Desktop with independent collapsible panels |
| 768–1023px | Compact navigation rail; overlay overview |
| <768px | Bottom navigation and left/right drawers |

Use container-aware layouts as available workspace changes. Do not cause body-level horizontal overflow. The Boards and optional Daily columns are intentional internal horizontal scrolling regions.

Mobile full-product bottom navigation: Today, Boards, Calendar, Habits, More. More/left drawer provides history, board shortcuts, Settings and secondary navigation. For R1 adapt to available routes without dead buttons. Use a persistent overview trigger in the Daily Tasks header; an outstanding schedule count and attention indicator are appropriate only for working features.

- Daily overview opens separately from the right. The navigation drawer opens from the left. Only one overlay should own focus at a time; provide a dismiss/back action and preserve main scroll position.
- Task editor becomes full-screen with vertically stacked content and expandable properties. On desktop use a centered modal.
- Boards support horizontal swipe and independent list vertical scrolling. Use long-press drag where reliable and explicit picker/menu alternatives for touch and keyboard.
- Advanced history filters use a bottom sheet on mobile; general dialogs may be full-screen or sheets according to content.
- Habit calendars use monthly grids with per-card previous/next arrows. Calendar mobile layouts are in §10.
- Touch targets should be at least 44px where practical; small visible glyphs may have larger hit areas. Avoid gesture-only actions and unintentional drag while scrolling. Respect safe-area insets.

## 5. Boards (R1)

### 5.1 Layout

Boards is the capture and organization workspace. The header has the selected Board's name, board actions and an accessible Add List control. Board navigation uses a horizontally scrollable row/selector of board names; board management actions live in a context menu/settings, not repeated inline Organize/Delete buttons. The add-board/list controls must not be pushed off screen by long content.

Display Lists horizontally with independent vertical scrolling. The list height extends to the workspace bottom. Keep headers and top/bottom quick capture accessible. Do not make the entire page vertically scroll through long individual lists. Resizing is per list within the limits in §3.4; persist width. Mobile uses comfortably wide swipeable lists rather than tiny equal columns.

### 5.2 List anatomy and actions

Order: name and active count, menu, always-visible type and category mapping, habit indicator when supported, top capture, active task cards, collapsible completed daily section, bottom capture.

- Header type: Regular or Daily. Mapping shows the stable category's user-visible name or Unmapped. Show the habit indicator only when actual habit configuration exists in the relevant release.
- List settings support name, Board, type, mapping, and existing Daily List properties: rotational allowance, cycle boundary (finish-cycle/wrap), mandatory vs rotational activity behavior, and eligible template configuration where applicable.
- The mapping is not a template-specific display name. Shared category identity remains stable when a template or block is renamed.
- Reorder Lists by drag and accessible move-left/right actions. Move Lists between Boards through a destination picker; preserve compatible data and established origin history semantics.
- Reorder Boards using existing organization controls, moved into management popups. Board settings expose existing relevant properties. Board color is approved for the full-product Calendar; avoid introducing a backend field just for R1 without checking scope.
- Confirm deletion with actual descendant counts and history impact from the existing operation. Keep the confirmation distinct from a reversible reorder or completion.

List menu: rename/settings, category mapping, type/Daily List settings, move/reorder, delete; Mark as Habit/Manage Habit is LATER. Duplicate List was illustrated but not explicitly approved as a separate feature; DECISION.

### 5.3 Quick capture

- Both top and bottom of every List have a compact Add Task action. This supersedes the original bottom-only capture and the earlier complaint about missing top placement.
- Open inline quick entry within the list; title is sufficient. Enter submits and keeps entry ready for another task. Escape/Cancel closes; Ctrl+Enter may also submit.
- Append new tasks to the bottom of their List by default, regardless of capture location. Do not alter underlying rotation order because capture was at the top.
- Retain unsaved text on server failure; disable duplicate submissions and provide retry. Keep the newly created task visible or provide confirmation/scroll-to-task without forcing the user away from capture.
- Global Add Task opens a compact dialog with appropriate source Board/List context. For an existing daily block, Add Task uses the list-first selector in §7.4.

## 6. Shared task cards and editors (R1 unless labeled)

### 6.1 Task cards and rows

Board cards show title and completion control always. Optional metadata: named colored labels, checklist completed/total count, description indicator only, priority and ordinary date indicators, recurrence kind, planner state as supported by existing task model. Do not remove implemented priority, progress or scheduling indicators just because the prototype omitted one. Use compact chips/icons and allow wrapping for long labels and titles.

Daily Tasks uses compact rows with the same core task component/semantics and always-visible source List name, recurrence indicator, and optional metadata. Do not repeat source Board/List unnecessarily in its own Board column. Hover or keyboard focus reveals drag handle and context menu on desktop; mobile always shows the menu.

Card selection opens task details, preserving source page, scroll offset and focus. Board task completion and Daily plan completion address the same correct task or occurrence.

### 6.2 Task editor

Desktop centered modal, max 760px. Header: source Board/List breadcrumb, title and completion, selected occurrence/day context where relevant, menu and close. Main column: title, description, subtasks and progress. Properties column: Board/List picker, inherited category, existing task priority, labels, recurrence and applicable schedule/ deadline fields. Mobile uses a full-screen editor with main content above expandable properties.

- Auto-save individual task edits rather than a single Save button. Show subtle Saving/Saved/Failed feedback. Preserve failed input, provide retry and avoid sending each keystroke as an independent conflicting write. Use existing revision and idempotency safeguards.
- Validate title; do not allow empty saved names. Show required and invalid fields near the controls.
- Subtasks support add, edit, deletion and reordering where supported. Display completion count. When required subtasks are incomplete, attempting parent completion opens details or explains the blocking condition; the server must reject incomplete completion. Completing the final subtask does not automatically complete the parent.
- For recurring tasks distinguish editable definition from the specific occurrence's progress and completion. Do not overwrite earlier completed occurrences or reset unfinished rotational progress.
- Board/List move can be a selection flow or dedicated dialog; show target and recurrence/date consequences before confirmation.
- Distinguish mandatory daily and rotational daily activity for Daily Lists. The prototype's single Add daily checkbox must not hide existing controls or flatten distinct recurrence types.
- Ordinary tasks may have both Deadline and Scheduled Commitment. Provide independent optional fields for due date, optional due time, commitment date/start/end. Validate complete window and end after start. For recurring activity, follow existing restrictions and warn before incompatible conversion. The prototype's mutually exclusive selector is only illustrative and must not be copied as the data model.

### 6.3 Context actions

Board task menu: edit, complete/reopen today's occurrence where allowed, recurrence settings, labels, move to Board/List, move to top/bottom, duplicate, delete. Daily row menu focuses on its assignment: edit underlying task, complete, move to block, postpone, reorder, open source List, remove from today's plan (use explicit disposition wording), delete permanently. Include Skip today for mandatory work rather than treating it like an ordinary postponed task.

Duplicate Task is approved UX intent: create a new active task with copied compatible content and unchecked subtasks, append to destination queue, do not copy completion history. DECISION: confirm existing endpoint and whether schedule/recurrence dates are copied before exposure. Do not silently duplicate a commitment.

### 6.4 Completion, Undo and deletion

- Ordinary task completion removes it from active Board queue; provide a 5-second Undo toast. In Daily Tasks retain completed assignments in collapsible completed section. A completion does not refill its automatically allocated slot.
- Daily activity completion affects the intended occurrence, never deletes the reusable definition. Completed daily tasks move into a collapsible completed section on Boards as appropriate to the current date/cycle. A mandatory occurrence tomorrow is fresh, with checklist unchecked. Unfinished rotational progress persists.
- Undo targets the exact completion (not a global app snapshot); restores applicable assignment and progress, recalculates affected current-day rotation using surviving completions and leaves unrelated edits/completions intact. 5-second UX window is approved; do not add a server-side validity restriction without authorization.
- Distinguish deleting a task definition from removing an assignment. Destructive actions use confirmed, accurate preview and existing backend atomicity. The current R1 cascade deletes linked history; preservation of history after source deletion is an approved later-product intent, not a change to this release (§13).
- Moving regular work between queues changes source association and underlying queue position. Append unless explicit position; moving a daily assignment between today's blocks changes only that day's current placement. Do not confuse these operations.
- Regular-to-Daily defaults to rotational under the current release spec and requires confirmation before removing dates. Daily-to-Regular requires confirmation before dropping recurrence. Daily-to-Daily preserves applicable recurrence. Cancel changes nothing.

## 7. Daily Tasks — main workspace (R1)

### 7.1 Header and overall structure

Daily Tasks is the primary execution view, not the scheduling-engine administration screen.

- Page header: title, primary Add Task, overview trigger. Date controls: previous/next, selected date (direct date picker), Today button.
- Template selector and distinct Plan controls. Expose existing explicit Refresh prominently (primary or secondary action) rather than regenerating on navigation, focus or every mutation. Date-specific versus reusable template editing must be clear.
- Compact overall completed/total count and progress bar. Show counts derived from actual effective completion and saved assignment/commitment state. Exact denominator for skipped/postponed/missed/early completed work is a DECISION; never fabricate progress or count one task twice.
- Needs Attention header indicator belongs to LATER. If R1 has a meaningful unmapped state in List settings, display that there without constructing the deferred dashboard.
- Vertical blocks are default; optional Columns view on desktop operates on the same saved plan. Use internal scrolling and sufficient column widths. Mobile displays vertical blocks; preserve user-selected desktop layout preference independently.
- Blocks normally expanded; individually collapsible, with stable order. Completed sections collapsed by default. Remember relevant view/collapse choices.

### 7.2 Block and task structure

Each block includes heading, optional informational time label, completion count, N, menu, ordered task rows, Add Task to Block and collapsible completed rows.

- Mixed mandatory, rotational and ordinary tasks; distinguish recurrence with icons/text. Do not create separate rigid task groups that prevent manual ordering.
- Each row shows completion control, title, source List, recurrence and relevant metadata. Menu/drag affordances follow §6.
- Display original automatic N target; manual extras may take total beyond N without warning or restriction from the target number. N is not a time estimate or maximum capacity.
- Unmatched mandatory activities use the automatically created Dailies block once per date; distinguish from user-created temporary blocks.
- Empty blocks explain no remaining tasks and offer an appropriate Add Task action.

### 7.3 Planning invariants — preserve existing scheduler

The UI must call existing server-authoritative operations. Do not duplicate the prototype allocator in the frontend.

1. Resolve owner-local date (initially Asia/Kolkata), date override, weekday assignment, otherwise blank manual day. Retain one saved plan per owner/date. Blank days still show mandatory work and commitments; do not auto-select ordinary/rotational work.
2. Category mappings and template eligible List order are independent of Board display order. Skip unavailable/empty/ineligible Lists; maintain stable category rotation across compatible blocks, dates and templates.
3. Mandatory Daily activities occur once per local date, in first compatible block or Dailies fallback, outside N. Do not create duplicate daily occurrences. Daily List rotating activities consume N within their per-List allowance, across all blocks in the day. Respect wrap/finish-cycle, partial completion, forward credits and occurrence progress.
4. Fill remaining slots with ordinary work using the existing circular horizontal rotation, one top eligible task per List turn. Preserve vertical queue precedence. No automatic assignment duplicates within the day.
5. Pending, completed and postponed automatic ordinary/rotational assignments all retain original slot charge and original automatic sequence. Manual additions do not advance horizontal rotation; manual display reorder or completion order does not redefine automatic selection sequence.
6. With no effective automatic regular completions retain starting cursor; otherwise resume from earliest unfinished original regular assignment or after the last selected List if all completed. Preserve existing fallback and availability rules. Do not reset on view changes, sync or switching layout.
7. Completion and postponement do not refill slots. Explicit Refresh reconciles valid saved work, exclusions and consumed capacity, fills unused or legitimately freed slots within existing rules and is deterministic for identical state.
8. Automatic day rollover and downtime recovery remain the same trusted, idempotent server operation; no synthetic ordinary missed-day plans or accidental future queue advancement. View history does not mutate plans.

### 7.4 Adding, moving and reordering work

Add Task to Block opens a dialog instead of expanding administrative controls in the checklist. Required user flow: choose applicable source List (show Board for disambiguation), then select an eligible Task/activity from the chosen List, then confirm. Show helpful empty states and disabled invalid/duplicate selections. Respect existing manual-placement rules, including blank days, early dated work and lower queue entries. Include Create New Task when appropriate and retain correct source/list identity.

Reorder within block and move between blocks by drag and by menu/explicit destination picker; up/down actions are preferred over confusing earlier/later text controls. Moving preserves original automatic charge and sequence, does not permanently remap source List, and may exceed target N.

Postpone dialog offers next block today or specific block today (these are moves), and tomorrow (true postponement). If no later block remains, communicate carry to tomorrow. No custom date postponement in this design scope. For mandatory work, use Skip today; it remains incomplete without tomorrow backlog. Any move must follow existing compatibility rules; unrestricted movement means no N-based restriction, not bypassing ownership, duplication or recurrence rules.

### 7.5 Historical and future dates

- Past saved Daily Plans are read-only for planning. Show real saved assignments and dispositions, including completed/skipped/postponed, not generated retroactively. Historical corrections through completion history are LATER and separate from editing a historical plan.
- Future dates show selected/default template, block structure and dated commitments. Prefer support for future template/configuration changes when existing operations allow it. Approved design labels future selections provisional, but R1 must not allocate future ordinary/rotational work, mutate cursors or fabricate occurrences. A future task preview beyond template structure is DECISION.
- Date navigation itself must not cause unintended scheduling mutation or cross-device divergence.

## 8. Templates and day-specific planner (R1 with decision gates)

### 8.1 Entry points and boundaries

Template management is accessible through the Daily Tasks template selector (choose existing, New Template, Manage Templates), not a separate permanent workspace tab. Plan is for the selected date only (edit dated blocks, add temporary block, reorder, explicit refresh/reconcile, reset adjustments if supported). Use dialogs or dedicated configuration view on desktop and a full-screen mobile flow.

Template = reusable structure. Day plan = saved date-specific snapshot. Clearly label the affected date/name before applying changes. Never overwrite past snapshots when editing a template.

### 8.2 Template management and editor

Manage templates shows name, ordered block sequence, block count, total N and weekday assignment. Create, edit, rename and delete using existing semantics. Deleting a template clears future references and preserves saved dates. Explicit Save/Cancel; discard editing draft on Cancel (confirm if necessary).

Editor fields and actions:
- Name; weekday assignment controls and date overrides via day selection. Resolve conflicts using existing rules and explain if replacing a weekday assignment. Blank fallback day when no template applies.
- Reuse stable category/block identities across templates; choose an existing category or create a new one. Each block can have distinct name/time/N per template configuration. Do not assume unique category occurrence within one template; repeated compatible blocks share rotation progress.
- Ordered block list, add/remove and drag/up/down reordering; optional time label; N numeric text input (not slider), non-negative integer, N=0 valid.
- Eligible mapped Lists, inclusion/exclusion and independent eligible List order. Include mapped newly eligible Lists per existing defaults. Do not merely display read-only labels for an existing configurable control.
- Preserve template semantics on weekday and category changes; preview or warn about affected mappings where necessary.

### 8.3 Edit selected day

A clearly dated planner dialog shows ordered blocks with names, times, N, eligible List information, temporary indication and actions. Explicit Apply Changes; Cancel changes nothing. Temporary blocks start empty with N=0 and accept manual additions; no permanent mapping to a one-day block. Blank-day manual operations already supported by R1; exact general temporary block creation/removal semantics are DECISION if not supported.

Changing N: approved intent adjusts automatically selected work while protecting completed and manually planned tasks. Existing R1 rule charges original automatic slots (including postponed/completed); decreasing N must never delete history or undo spent capacity. Reconcile eligible incomplete automatic assignments only via existing operations; if actual rule differs, surface the conflict before changing scheduler behavior. Daily tasks excluded from automatic target except rotational Daily activities, which do consume N.

Switching templates mid-day: show confirmation and impact; preserve completed work, mandatory completion state and compatible manual placements, recalculate pending automatic selections using existing reconciliation rules, carry spent capacity across matching blocks by category order. If manual work becomes incompatible, existing specified behavior postpones it; approved intent is to protect manual work, so explicitly present what happens rather than silently losing it. No silent reassignment to a random block. DECISION if the owner wants a destination review flow instead of existing automatic compatible/postpone handling.

Block removal: confirm disposition of unfinished items and historical information. Incomplete work follows existing eligibility/rollover rules. Temporary block removal must not delete its source tasks. Reset adjustments was illustrated but precise behavior (which manual placements, postponements and spent slots survive) is DECISION. Do not implement reset by clearing a saved plan.

## 9. Daily overview (R1 subset; full-product layout approved)

### 9.1 Structure

On desktop the right panel is visible by default, independently collapsible and resizable (320px default, 260–480px). Independently scrollable. Main plan remains prominent. Header: Daily Overview, collapse/close action. Individual sections collapse; Schedule for Today expanded by default, other sections remember last expansion. Show meaningful counts.

Mobile uses one separate right drawer for ALL sections; do not place schedule above the main blocks and secondary sections below. This supersedes the earlier Release 1 mobile layout visually. Header trigger is reachable regardless of main scroll position, with the pending schedule count and relevant warning signal where supported.

Order: Schedule for Today, Postponed until Tomorrow, Needs Attention, Upcoming — Next 7 Days. Only existing schedule/postponement are functional in R1. Do not fill the panel with nonfunctional sample warnings.

### 9.2 Schedule for Today (R1)

Show date-specific commitments, due-date-only and due-time items with source List, actual date/time/interval, priority, completion and contextual actions. Clicking title opens the real shared task editor. Add scheduled task opens normal task editor with relevant date fields, not a separate task model.

- Fixed-time interval: e.g. 10:00–11:00. Deadline with time: Before 18:00. Date-only: Due today. An ordinary task with both dates can appear on both relevant dates but only once in the active plan when both properties are relevant today; schedule takes precedence over duplicate block selection.
- Overlapping commitments remain separate and visible. No fitting or automatic rescheduling.
- Sort timed entries chronologically, date-only by descending priority, deterministic tie-break by due date and stable identity, following actual R1 rules.
- Preserve overdue deadlines until resolved; unresolved past windows display under Missed with original times. A missed commitment alone is not an overdue deadline. Distinguish overdue, missed, skipped, completed and postponed visually and in accessible labels. Support early manual selection and completion according to existing backend.
- A time label on a flexible block is not a deadline.
- Retain schedule semantics for historical/future date navigation: saved past record, future dated commitments, not invented historical allocations.

### 9.3 Postponed until Tomorrow (R1)

Show explicitly deferred ordinary/rotational work for the selected/current day, with source List and details. Each row is clickable and opens the same card editor; do not show a bare text list. Keep postponed work out of active blocks and automatic reselection for the local day. Preserve precedence and original charge; no refill merely because a task was postponed. At midnight unresolved work becomes eligible according to source queue, relative order and mapping; unmapped remains pending on Boards.

Approved restore action reverses postponement and returns work to today's plan, without duplication or additional rotation charge; DECISION verify operation exists and agree destination (original/current compatible block vs explicit picker, or no compatible block) before exposing it. Skip today for mandatory occurrences is distinct and never becomes an ordinary backlog.

### 9.4 Needs Attention (LATER)

Advisory panel, not automatic allocation. Show actionable items:
- Unmapped List with pending tasks. Action: map category or open List.
- Mapped List whose category is absent from selected template. Action: inspect or assign for today, where permitted.
- Neglected List or Board: pending work and days since last relevant completion; show original area, last completion and pending count. Actions: open source, review allocation or add next task manually.
- Configurable global neglect threshold (prototype example 5 days; exact first-use default and never-completed handling require specification). Empty areas must not generate neglect warnings. Board-level aggregation and deliberate exclusions need clarified semantics.

### 9.5 Upcoming — Next 7 Days (LATER)

Rolling next seven days after selected date, not the remainder of the calendar week. Group commitments and deadlines by date/time, with source and click-to-editor. Show View Calendar when available. Do not show speculative future ordinary rotation as a fixed commitment. Deduplicate dual-dated task entries on relevant dates using schedule rules.

## 10. Habit Streaks and Calendar (LATER)

### 10.1 Habit Streaks

List-level tracking: a habit is linked to a source List, not an independent daily checkbox. Completing at least one eligible scheduled task from the List satisfies that day. Habits derive from actual task completion facts; never fabricate history or provide independent manual check-ins.

Desktop: compact horizontal habit rows with identity, source, status, current/longest/ completion-rate statistics and yearly contribution-style heatmap; year navigation, Board filter and Add Habit. Display binary states with distinct completed, missed, not scheduled and future/untracked states, accessible state names and selected date detail. Custom habit color affects completed cells; missed/neutral states remain distinguishable. No intensity based on task count.

Mobile: stacked habit cards, monthly grid with left/right arrows per habit (independent month navigation) and date selection that reveals actual completed tasks. Current/longest streak and completion rate are lifetime stats, not recomputed as a selected-month-only total; exact denominator and handling of pause intervals require definition.

- Configurable per habit streak mode: scheduled-day mode default (unscheduled days pause rather than break; missed scheduled days break); strict daily mode counts every calendar day requiring completion. Define today-in-progress and first/last tracking date consistently.
- Manual habit ordering via drag plus accessible up/down actions.
- Create from Board List management or Habit Streaks Add Habit, select existing source Board/List; avoid duplicate habit definitions for one List unless expressly authorized later.
- Settings: custom display name, color, source List link, calculation mode, pause/resume/remove with confirmation, source navigation. Pause must preserve history; define precise interval effects, strict-day handling and resumption semantics before implementation.
- Historical date selection read-only for habit details; actual historical completion corrections originate in Completed Tasks, then derived streak statistics recompute. If originating List is renamed/moved/deleted, historical impact follows agreed retained-data lifecycle in that release.
- Empty/no-habits and no-data states should guide creation, not display fictional streaks.

### 10.2 Calendar

Calendar plans commitments and workload; Daily Tasks executes a flexible saved routine. Default desktop Week, default mobile Month. Provide Day/Week/Month switching, previous/next period, Today, direct date navigation as useful, filters and Add Task. Week start configurable in Settings. Use owner timezone/local dates; display full 24-hour timed grid initially scrolled to working hours. Working-hour start preference can be set; exact default follows product settings.

| Item | Representation |
|---|---|
| Fixed-time commitment | Interval in timed grid |
| Deadline with time | Point-in-time marker (not duration) |
| Date-only deadline | All-day section |
| Flexible plan | Separate toggleable untimed section |
| Rotational/mandatory work | Within flexible block summary; future previews not fixed |
| Postponed work | In destination plan when actually scheduled |
| Completed work | Hidden by default; toggle visible muted styling |

Desktop weekly grid: all-day row, chronological 24h grid, separate flexible plan summaries below. Show overlapping events individually and avoid misleading inferred durations. Selecting a flexible block inspects allocation or navigates to Daily Tasks. Day view shows single timeline alongside untimed plan (collapsible/overlay if narrow).

Monthly grid cells show date, important commitments, assigned template name and compact daily completion indicator for saved days. Avoid listing every rotational task in cells. Overflow count and date click open a preview with option to Open Daily Tasks. Preview shows commitments/deadlines and flexible blocks/template; future ordinary tasks remain provisional, not persisted from preview.

Mobile Month: calendar grid and selected-day agenda underneath; dots/compact markers where needed. Mobile Week: chronological agenda with seven-day date strip (not compressed timed grid). Mobile Day: single-day timeline plus collapsible flexible plan.

Interactions:
- Click event opens shared task editor. Click empty time slot can prefill date/start time; validate end. Drag timed commitment changes date/time, resize changes duration; drag deadline marker changes due time/date, all-day item changes due date. Preserve a task's other independent date property unless deliberately edited; warn on conflict.
- Drag flexible task into timed grid changes scheduling semantics; require explicit confirmation and ensure it is an eligible ordinary task. Do not transform a block label into an actual event.
- Board-based event colors independent from accent/labels; semantic missed/overdue markers and accessible names still present.
- Filter fixed-time, deadlines, flexible plans, template labels, completed tasks and source Boards. Filtering alters visibility only; no queue or plan mutations.
- No third-party sync/reminder implementation implied. Cross-midnight windows, overlap lane layout, date property interactions with early completion, and touch rescheduling details need specification consistent with existing schedule model.

## 11. Completed Tasks (LATER)

### 11.1 Page and filters

Compact, searchable chronological history, latest first, grouped by completion date by default. Default Last 7 Days. Header search plus date range (Today, Yesterday, Last 7/30 Days, All Time, Custom), Board/List, label and type filters; grouping by date, Board or List. Display compact matching record count, no additional productivity charts. Groups collapsible; empty/filter states and pagination/incremental loading as needed for long history.

History row: title, original Board/List context, completion date/time (stored owner-local date plus timestamp), recurrence indicator, optional labels/subtask count, context menu. Read-only details use shared editor structure; do not put prominent live completion controls on historical rows. On mobile advanced filters use bottom sheet, details full-screen.

### 11.2 Historical behavior

- One record per effective ordinary completion or recurring occurrence, not one mutable date on a recurring definition. Multiple days of completing a recurring task yield distinct records. Preserve historical title, source Board/List and relevant completion snapshot.
- Approved future intent: renaming, moving and deleting source task/List/Board must not erase history, unless user explicitly deletes a history entry. Existing R1 permanent deletion cascades completion history and is already tested; this future intent requires explicit data retention policy/migration and is not an R1 requirement.
- Reopen regular task: confirmation, restore to top of original List by default (or select destination if removed), optional manual addition to today's plan. Do not undo unrelated completed tasks or blindly rewind previous rotation. Record reversal and update effective history/stats rather than treating a new task as a historical correction.
- Reopen daily activity affects selected occurrence only; no mutation of today's separate occurrence or source recurrence because a historical date is corrected. Historical planning remains read-only.
- Duplicate creates new active task without altering historical statistics. Permanent history deletion is a separate individual confirmed action; define effective deletion and derived-stat recalculation before implementation.
- Read-only task details show completion snapshot, source context, description, subtasks, dates and available reopen/duplicate/open-source actions. A deleted source is explicitly unavailable, not a dead navigation link.
- Historical correction, origin snapshot retention, missing destination handling and reversal semantics require backend policy, coordinated with Habit Streaks and calendar completion indicators. No historical restoration or history management is added before Ticket 12.

## 12. Settings, interaction feedback and accessibility (R1 subset)

### 12.1 Settings and persistence

Settings: Light/Dark/System, accent presets, relevant view preferences; full-product neglect threshold, Calendar week start and working-hour initial scroll controls are available only with corresponding implemented behavior. Keep existing account/session actions. Template management also accessible from Daily Tasks selector as primary entry point. Prototype reset sample data and scope notes are demo-only and must not appear in production.

Persist user presentation preferences locally or through existing owner settings after codebase audit. Width/collapse state, layout selection and per-section expansion should survive reload. Confirm whether cross-device synchronization of UI preferences is expected; production task state is always authoritative on server.

### 12.2 Saving and feedback

| Action | Behavior |
|---|---|
| Task editing | Autosave with visible state and recovery |
| Completion | Immediate server mutation; 5-second Undo toast after success |
| Reorder / move | Immediate; retain position on success; rollback/reconcile on failure |
| Simple List configuration | Immediate where existing interaction supports it; explicit confirmation for consequential changes |
| Template editing | Save/Cancel |
| Day-specific planner | Apply Changes/Cancel |
| Destructive or incompatible conversion | Impact preview and confirmation |
| Historical correction | Confirmation in later release |

Use pending state to prevent accidental duplicate submissions. Distinguish failed action from expired authentication and stale revision. Surface retry/reload, keep input, preserve unrelated changes, refresh server state after success. Refetch on focus/reconnect without reallocating Daily Plans. Do not toast success before persisted operation succeeds. No privilege keys or server-only operations in client.

Toast: concise confirmation/error, Undo where supported, close button, accessible status; routine completion Undo expires after 5 seconds. Avoid blocking core tasks with long messages. Confirm deletion and risky conversion via dialog.

### 12.3 Keyboard and accessibility

- Basic keyboard behavior now: Tab/Shift+Tab, Enter quick capture, Ctrl+Enter submit where applicable, Escape close active overlay, standard control interaction, visible focus.
- Proposed panel shortcuts Ctrl+Shift+B / Ctrl+Shift+O must be checked for browser conflicts; avoid intercepting shortcut when typing or inside inappropriate dialog. Provide visible button alternatives.
- Global Ctrl+K command palette/search deferred.
- Semantic headings, labels, buttons, regions and associations; correct ARIA state for expanded panels, menu, modal and completion. Announce save and error state. Do not rely on color alone. Provide sufficient contrast, touch targets, keyboard reorder and focus recovery.
- Honor reduced-motion preferences; do not introduce distracting animations. Avoid scrolling the underlying page while a modal is open.

## 13. Compatibility decisions and implementation guardrails

The following table records where approval of the visual prototype does not automatically authorize a release behavior change. Use it during the codebase audit. Until resolved, retain the existing verified Release 1 contract and implement only compatible presentation.

| ID | Approved intent / potential discrepancy | Required disposition |
|---|---|---|
| D01 | Both quick-capture placements; independent list scrolling replaces earlier bottom-only/single vertical workspace scroll. | Visual correction; implement without changing queue order. |
| D02 | Mobile right overview drawer replaces earlier above/below schedule and postponement layout. | Visual correction; retain overdue/Missed, schedule and postpone functionality. |
| D03 | Prototype collapses recurring work into one Daily checkbox and makes all daily work outside N. | Do not copy. Existing mandatory vs rotating Daily List allowance/cycle UI remains; rotational consumes N. |
| D04 | Prototype uses mutually exclusive schedule modes. | Do not copy. Existing independently optional deadline and interval, including both, must remain. |
| D05 | Prototype shows provisional allocated tasks for future dates. | R1 future template/configuration + dated work only. No future ordinary allocations; define any richer non-mutating preview separately. |
| D06 | User-approved N adjustment protects completed/manual work; prototype simplified allocator may refill/reorder. | Keep original charge, sequence, spent capacity, allowance, skip/postpone and explicit Refresh semantics. Audit actual change-N endpoint; clarify decrease and refill policy if mismatch. |
| D07 | Mid-day template change should preserve manual work. Existing spec postpones incompatible manual work, preserves compatible placement. | Present conflict/impact; no silent loss. Decide whether user review/destination choice is required as extension. |
| D08 | Temporary empty blocks and manual moves above N. | Existing blank-day/manual extras are core; audit general day-specific temporary block addition/removal and compatibility rules. Clarify removal disposition. |
| D09 | Restore postponed until tomorrow. | Approved feature intent; verify undo-postpone operation, target block and original charge preservation; do not fake via new task/duplicate assignment. |
| D10 | Task duplication approved, List duplication illustrated. | Audit support; Task duplication reset checklist/history, clarify copy date/recurrence; List duplication not separately approved. |
| D11 | Preserve historic records after deleting source, and allow historical reopen/correction/deletion. | LATER. Current R1 confirmed cascade deletes linked completion history; maintain tested semantics and accurate impact preview until retention contract migration approved. |
| D12 | Needs Attention, Next 7 Days, Habit Streaks, Calendar and Completed Tasks rendered in prototype. | Explicitly out of scope R1 per existing spec. No dummy production pages, warning counts or pretend history. |
| D13 | Reset adjustments and manual regeneration surfaced during design. | Keep existing explicit Refresh. Do not implement reset until semantics for manual work, completed/postponed/skipped charge and saved history agreed. |
| D14 | Daily/block progress count and overview badge. | Define denominator for skipped, postponed, missed, direct completions and scheduled entries; avoid counting a dual-dated task twice. Display counts supported by real state. |
| D15 | Habit completion calculation and pause/strict-day semantics; neglected days/never-completed thresholds and Board aggregation. | LATER specification required; sample heatmaps and simulated history are not evidence. |
| D16 | Source Board colors and persisted widths/theme preferences. | Frontend presentation preferences are approved; inspect current settings/storage and avoid unauthorized schema changes. |
| D17 | Full Calendar rescheduling/resize overlaps and historical record deletion/reversal. | LATER; validate behavior with relevant release spec before implementation. |
| D18 | Browser visual validation of prototype not performed because local Chromium failed to start. | Implementer must visually review real desktop and mobile states; prior static checks do not certify layout or real drag/focus behavior. |

## 14. Pre-deployment UX acceptance and regression checklist

The follow-up ticket(s) should map this checklist to repository files, existing tests and verified operations. These are acceptance targets, not a replacement for the Release 1 test matrix. Proposed ticket grouping is shell/shared system, Boards/editor, Daily Tasks/planner/overview, responsive/accessibility/regression; no ticket numbers are assigned here.

### 14.1 Visual and responsive checks

- [ ] Compare actual UI against approved prototype at 1440×900, 1280×800, tablet width and 390×844 mobile (representative review sizes, not restrictive targets). Test Light, Dark and System, all theme presets, collapsed and expanded navigation, resized Lists and overview.
- [ ] Verify active navigation, board selector/shortcuts, consistent spacing/typography, accurate chip metadata, card wrapping, intentional scroll regions, long board/list/task names, empty and heavily populated screens.
- [ ] Verify Board column resize limits, independent vertical List scrolling, top/bottom capture visibility, overflow and persistent preferences after reload. Add controls remain reachable across many Lists/Boards.
- [ ] Verify vertical Daily plan and optional columns use the same state, independent overview scrolling, mobile drawer reachability, no hidden schedule or main-content obstruction.
- [ ] Verify centered desktop task modal, full-screen mobile editor, menu anchoring, dialogs and confirmation impact, no clipping, focus traps/return, keyboard navigation and accessible alternatives to drag.

### 14.2 Functional flows

- [ ] Sign in/out; owner isolation unchanged; launch directly into saved today, reload without reallocation.
- [ ] Create/rename/select/reorder/move Board/List; map/unmap; edit Daily List allowance/cycle and recurrence with confirmation. Delete with descendant/history preview; cancel changes nothing.
- [ ] Add rapid tasks from both ends of List; new title-only task always appends. Failed save retains input. Long cards with labels, description indicator, priority, dates, subtasks render and edit correctly.
- [ ] View/edit the same task from Boards and Daily Tasks. Attempt incomplete parent, finish subtasks, explicitly complete parent, Undo exact completion within toast window. Confirm separate recurring occurrence semantics and unchanged unrelated state.
- [ ] Select template/weekdays/date override/blank plan; edit eligible Lists/order, blocks/N numeric input, apply/cancel. Add manual work through List-first picker. Reorder and move via pointer/menu/keyboard/touch, including above N, retaining automatic charge.
- [ ] Postpone ordinary/rotational work, skip mandatory work, Refresh twice, verify exclusion and no replacement for spent slots; restore only if D09 resolved. Switch template mid-day and verify completed facts and compatible manual work. Read past/future dates without new history or queue mutation.
- [ ] Test deadline only, fixed commitment only and both; overlap, overdue, Missed, early completion and dual date deduplication. Verify mobile overview shows the same meaningful states and actual task details.
- [ ] Review all available production paths for unsupported placeholder controls and deferred feature leakage.

### 14.3 Existing release regression and reliability

- [ ] Retain all previously verified scheduler tests (regular horizontal/vertical rotation, five next-day completion examples, mandatory fallback, allowance/cycle, fresh checklist, repeated compatible categories, blank day, original charge, idempotent Refresh, midnight/downtime recovery).
- [ ] Retain API/browser tests covering dual date/overlap, ownership, stale conflicting edits, lost response deduplication, transaction failure, independent sessions, exact Undo, safe cascade and cancellation.
- [ ] Verify sync on focus/reconnect sees saved changes without reshuffling; no browser-local authoritative allocator or fake persisted history.
- [ ] Run repository typecheck, lint, automated API and browser suites, production build and any required migrated test database checks. Record commands, outcomes and skipped tests truthfully. Re-run affected live checks with owner-provided configuration when needed.
- [ ] Record corrective acceptance evidence separately; preserve Ticket 11's evidence and existing scope. Ticket 12 remains blocked until corrective UX acceptance is complete, then retains hosted Cron/Vault/HTTP, production routing/persistence and physical laptop/phone checks.

## 15. Handover workflow

1. Keep this document and approved prototype together in the repository at `docs/UI-UX.md` and `docs/design/prototype.html`.
2. Audit actual frontend routes, component tree, styling, backend API, persisted schema, current tests and tickets against the scope table and §13; record path-specific gaps, existing support and any required owner decisions.
3. Prepare a corrective milestone before Ticket 12, split as needed into focused implementation tickets with dependencies and concrete acceptance checks. Do not expand Release 1 by implementing the full-product prototype.
4. Implement in small reviewable increments using the existing React/TypeScript/Vite, React Router, TanStack Query, Tailwind/accessibility controls and server-authoritative Supabase architecture. Prefer shared components and existing operations over replacement scheduling code.
5. At each increment compare against this document and prototype, test state and persistence, and update design/spec only with explicit approved behavioral changes. Review actual rendered UI, not screenshots alone.
6. Complete UX regression acceptance and then proceed with deployment Ticket 12.

### Change log

- v1.0: Consolidated all ten approved design stages and approved prototype baseline; reconciled the documented Release 1 boundaries without granting new backend scope; recorded unresolved behavior in §13.
