# Product Requirements Document — Personal Productivity Dashboard

**Version:** 0.1 — consolidated initial PRD  
**Date:** 26 December 2026  
**Status:** Ready for repository handoff and targeted requirements review  
**Working name:** Personal Productivity Dashboard (final name not selected)  
**Target platforms:** Responsive web application (desktop and mobile browser), followed by Android  
**Audience:** The owner and coding agents implementing the application

## 1. Purpose and product principles

### 1.1 Problem

The owner needs one practical system to organize project work, internship responsibilities, exam preparation, routines, hobbies and personal tasks. Existing task boards are convenient for capturing work, but they require repetitive manual daily planning. Habit trackers and calendars are often separate systems.

The application should combine these capabilities without introducing unnecessary maintenance or becoming a major project in its own right.

### 1.2 Solution

A personal productivity dashboard built around five interconnected views:

1. **Daily Tasks:** The default home page and execution interface. A dynamically generated, block-based checklist of today's work.
2. **Boards:** The primary task creation and organization workspace, using a Kanban-style board/list/card model.
3. **Habit Streaks:** List-based habit tracking with heatmaps, progress and streaks.
4. **Calendar:** A lightweight view of scheduled commitments and deadlines.
5. **Completed Tasks:** Completion history, search and restoration.

The Android application later adds native reminders, alarms and home-screen widgets.

### 1.3 Principles and scope

- Build a useful web release quickly, then use the application while subsequent features are developed.
- Support one authenticated owner initially; team collaboration is not required.
- Keep one shared source of truth across all views and devices. Do not create separate tasks for boards, planners, calendars or widgets.
- Automate routine task allocation while allowing manual overrides.
- Prefer manageable task counts over strict time budgeting. Blocks may have optional times for context; tasks do not require durations.
- Use familiar Kanban, calendar and heatmap interaction patterns, but give the application its own visual identity.
- Prioritize free-tier deployment, straightforward maintenance, and conventional, testable implementation.
- Avoid feature expansion and infrastructure complexity unless they solve a concrete requirement.

### 1.4 Success criteria

- The owner can capture work quickly in boards and lists, and obtain a usable daily plan without manually selecting every task.
- Different responsibilities receive fair attention through persistent round-robin rotation.
- Daily and recurring activities coexist with ordinary one-off work.
- Manual edits are not lost when a plan is recalculated.
- Completing a task updates every relevant view consistently and supports accurate historical habit tracking.
- The web version is usable on laptop and phone, with Android widgets and reminders added without rewriting the core scheduling system.
- The initial hosted version operates within free-tier allowances for expected personal usage.

## 2. Domain concepts and relationships

These are product-level definitions. The implementation specification should refine them into a consistent glossary and data model.

| Concept | Meaning |
|---|---|
| Board | A collection of lists representing an area of life or work. |
| List | An ordered queue of tasks within a board. It may map to a daily block category and may be tracked as a habit. |
| Regular list | A list whose eligible tasks participate in horizontal round-robin allocation. |
| Daily list | A list guaranteed consideration each day, containing mandatory daily tasks and/or vertically rotating recurring tasks. |
| Task / card | The shared definition of an activity, with metadata, checklist, recurrence and scheduling properties. |
| Ordinary task | One-off work, removed from the active queue after completion. |
| Daily task | A recurring activity that should appear once per calendar day. |
| Rotational task | In a Daily list, a recurring activity selected sequentially and cyclically; completing it advances the vertical rotation. |
| Task occurrence | An instance of a recurring task for a particular date or rotation cycle. Completing an occurrence does not destroy its task definition. |
| Completion record | Historical evidence of a completed ordinary task or recurring occurrence, including completion time and originating list. |
| Block category | A reusable grouping such as Work, Morning Routine, Exercise, Break or Hobbies. Lists map to compatible categories rather than to one particular day's block instance. |
| Block | An ordered group of daily checklist entries, with an optional time window and a default task count N. A day may contain several blocks of the same category. |
| Day template | A reusable configuration of a day's ordered blocks, their capacities, optional times and eligible-list rotation order. |
| Daily plan | The persisted allocation of tasks to blocks for a particular date, including manual overrides. |
| Postponed task | A pending task explicitly deferred until the next eligible day; it should not immediately reappear in the same day's automatic plan. |
| Habit | Tracking configuration attached to an existing list; not a separate source of tasks. |
| Scheduled commitment | A task that must occur in a specified time window. |
| Deadline | A date, optionally with a due time, by which a task should be completed. Not the same as a required execution window. |
| Reminder | An independently configured trigger associated with a task or recurring occurrence. |

Example hierarchy:

- Work board → Internship list, Crispit list, CDS Preparation list, SSB Preparation list.
- Fitness board → Exercise list (Daily; marked as habit).
  - Stretching: mandatory daily task.
  - Abs, Chest, Shoulders, Back: recurring rotational tasks.
- Work Block 1 and Work Block 2 can both use the Work category.
- All these views operate on shared task definitions, daily allocations and completion records.

## 3. Application layout and navigation

- Default opening page: Daily Tasks.
- Navigation menu/sidebar includes Daily Tasks, Boards, Habit Streaks, Calendar and Completed Tasks.
- Desktop: use available width for the main content and relevant secondary panels.
- Mobile: use a responsive single-column layout and menu/drawer navigation.
- Editing controls, checkboxes, drag-and-drop alternatives and dialogs must remain usable on touchscreens.
- Provide consistent loading, empty, success and error states. Never silently lose an unsaved or failed action.
- Use a distinct, clean, functional visual design. Exact colors, typography, component sizing and branding are not yet specified.

## 4. Boards, lists and task cards

### 4.1 Boards and workspace layout

- Create, select, rename, edit, reorder and delete multiple boards.
- Create multiple lists inside each board.
- Provide a horizontally scrollable board selector and horizontal scrolling through lists within the selected board.
- Each list displays a vertical stack of task cards.
- The workspace scrolls vertically as a whole, according to the longest list; do not give each list its own independent vertical scrollbar.
- Provide quick task creation at the bottom of a list and an accessible add-list control.
- Use touch-friendly interactions; cross-list drag-and-drop should have a reliable menu-based alternative.

Illustrative desktop layout:

    [Menu] Boards     [Work] [Fitness] [Hobbies] [Personal] [+ Board]
    ----------------------------------------------------------------
    Work
    +----------------+----------------+----------------+-----------
    | Internship     | Crispit        | CDS Prep       | + List
    | [ ] Task A     | [ ] Task D     | [ ] Task G     |
    | [ ] Task B     | [ ] Task E     | [ ] Task H     |
    | [ ] Task C     | + Add task     | [ ] Task I     |
    | + Add task     |                | + Add task     |

### 4.2 List configuration

- Name, parent board, position and list type (Regular or Daily).
- Optional mapping to a daily block category. Unmapped lists remain fully usable as ordinary backlogs.
- Allow list mapping and selection while creating or editing lists and while configuring templates.
- Support configurable contributing-list order for block allocation, independent of the visual board ordering if necessary.
- Daily lists may have a configurable number of rotational tasks to contribute per day (see section 6).
- Provide a Track as habit option.
- Neglected lists, including unmapped lists with pending work, are surfaced in Needs Attention after a configurable threshold.
- Renaming a board or list must not break associations. Use stable identities.

### 4.3 Task card properties

Provide a compact card and an expanded details/editing interface, informed by familiar task-management conventions.

Required properties and indicators:

- Title and optional description.
- Customizable color-coded labels; proposed default is reusable labels across boards.
- Parent board/list and position in its queue.
- Numerical priority weight; higher weights indicate greater importance.
- In Release 1, only ordinary tasks support deadlines and scheduled windows. Recurring tasks retain reminder support from Release 2 (§10).
- Optional checklist of subtasks, with progress such as 2/4.
- Applicable daily/rotational recurrence setting.
- Planner status (allocated today, postponed, completed where relevant).
- Optional item-specific reminder configurations.
- Compact cards should surface useful metadata such as labels, date/time, checklist progress and recurrence/plan status without unnecessary clutter.

No task duration, automatic splitting or time-based task fitting is required.

### 4.4 Task interaction and completion

- Clicking a card opens details.
- Clicking the checkbox of an ordinary task with no outstanding subtasks completes it immediately.
- Clicking the completion control while subtasks remain incomplete opens the card and displays them.
- A parent task cannot be completed until all required subtasks are checked.
- Subtasks are internal to their card and do not consume separate daily allocation slots.
- Proposed default: after checking the final subtask, enable explicit parent completion rather than automatically completing the parent.
- Provide an immediate Undo action after accidental completion.
- Completion synchronizes with Daily Tasks, Calendar, Completed Tasks and Habits as applicable.
- Recurring occurrences reset/retain their definitions for future occurrences; they do not disappear permanently from their source list.

### 4.5 Reordering and moving

- Reorder tasks vertically within a list; move tasks horizontally across lists within the same board.
- Reorder lists horizontally and boards through their selector.
- Provide a Move to action that selects destination board, then destination list, allowing moves across boards and lists without dragging.
- Suggested defaults: new tasks and menu-moved tasks append to the destination queue unless manually positioned.
- A task follows the scheduling rules of its destination list after a move. Its title, description, labels, subtasks, applicable deadline and other non-conflicting metadata are retained.
- Regular → Daily: join the destination's vertical rotational queue by default. If the task has a deadline or scheduled window, explain which dates will be removed and require confirmation before moving it. Cancellation leaves the task unchanged.
- Daily → Regular: display a warning that daily/rotational scheduling behavior will be lost; confirm before converting.
- Daily → Daily: preserve applicable recurrence behavior.
- If moved during the day, reconcile its planner assignment on refresh. Retain it if compatible; otherwise reallocate or postpone.
- Task cards may be manually added to today's compatible block from the Boards view.

### 4.6 Deletion

- Require explicit confirmation for deletion of a task, list or board.
- Clearly communicate cascading impact: list deletion includes its tasks; board deletion includes its lists and tasks.
- Remove relevant active planner entries, template/list mapping references, calendar entries, reminder configurations and scheduling references.
- Permanent deletion of a task, including its completion records, recalculates affected habit history. Deleting a tracked list also removes its habit history; warn accordingly.
- No recycle bin or soft-delete recovery UI is needed initially.
- Distinguish deleting an entire recurring task definition from undoing one completed occurrence. Do not silently remove the entire definition when editing an occurrence.

## 5. Daily Tasks: layout, templates and blocks

### 5.1 Layout

Daily Tasks is a checklist, not an hourly calendar.

Desktop:
- Main column: date/navigation, active template, refresh/recalculate control, sequential blocks and their checklist entries.
- Side column: Schedule for Today, Postponed until Tomorrow, Needs Attention, Upcoming This Week.
- Blocks are expanded by default and optionally collapsible.
- Show the originating list or board on a task where useful; expose completion, card details, manual add, reorder and postpone actions.

Mobile:
- Date and template selection at the top.
- Schedule for Today immediately below, expanded by default and collapsible.
- Daily blocks subsequently displayed in order, expanded by default and collapsible.
- Supplementary sections below the main checklist (exact order of postponed/attention can be flexible).
- Completed ordinary tasks are cleared from the active checklist, not accumulated indefinitely.

### 5.2 Blocks

Each block has:
- Custom name, category and order within the day.
- Optional start and end times to communicate routine structure.
- Default task count N for automatically allocated non-mandatory tasks (e.g. 4 or 5).
- Eligible source lists, with configurable list rotation order.

N is a soft automatic workload target, not a hard maximum. Manual additions may exceed it. Daily mandatory tasks do not consume N. Optional times do not constrain task allocation; do not split tasks or shorten blocks automatically around commitments.

- Multiple blocks may share a category within one day.
- Tasks can be reordered and dragged between compatible blocks.
- Do not ordinarily move tasks into incompatible blocks. The blank manual day provides an escape hatch for exceptional arrangements.
- Tasks may be added from a board or directly from the planner using existing task cards.

### 5.3 Day templates and assignment

- Create, edit, rename and delete reusable templates; define their block structure, optional times, capacities and list rotation order.
- Example templates: Regular Working Day, Weekend, Exam Preparation.
- Assign templates by weekday or specific calendar date; allow a manual override for an individual date.
- Changing a day's template reorganizes pending assignments under the replacement template and preserves completed records.
- Preserve manually added tasks in compatible blocks when possible; otherwise put them in Postponed until Tomorrow.
- Template edits for a particular day should not silently rewrite the underlying reusable template unless the user explicitly edits it.
- Blank/manual template: allow manual tasks and user-created blocks without automatic ordinary or rotational allocation. Keep mandatory routines, Schedule for Today and applicable habit reminders (§14.1).

## 6. Daily Tasks: allocation and queue behavior

This section is the most important custom business logic. The detailed specification must make the algorithm deterministic and test its edge cases.

### 6.1 Horizontal round robin

- For a block's eligible regular lists, select the topmost eligible task from each list in configured circular order; then continue down the lists on subsequent passes.
- Skip empty lists, and skip already allocated occurrences/tasks to prevent duplicate entries.
- Continue the rotation across compatible blocks and dates rather than resetting to the first list every time.
- Only completion commits rotation progress. Deferring a task changes its pending eligibility without marking it complete.
- For the next day, start with the list of the earliest unfinished automatic regular assignment in original allocation order across compatible blocks. Continue in circular list order from there. If all were completed, resume after the last automatic selection. With no completions, retain the starting position.
- Undoing today's completion restores that assignment to its original position for this calculation. Manual display order and the order in which tasks were completed do not affect it.
- Store temporary allocation position separately from committed progress, so generating a full day's plan advances a temporary cursor but does not falsely record completions.
- Preserve queue ordering, manual overrides and pending work. The scheduler must not duplicate work or lose an earlier uncompleted task.

Example (assume all eligible, no mandatory tasks, N = 3 per Work block):

| List order | Top task | Next task |
|---|---|---|
| Internship | I1 | I2 |
| Project | P1 | P2 |
| CDS | C1 | C2 |
| SSB | S1 | S2 |

Initial plan: Work 1 = I1, P1, C1. Work 2 = S1, I2, P2. On successful completion of all six, the following compatible rotation continues with C2, S2, then the next eligible internship/project tasks. Allocation alone does not advance committed progress.

### 6.2 Daily lists and vertical rotation

Daily lists are considered every day rather than waiting their turn in the horizontal rotation.

- Mandatory Daily tasks appear once per calendar day in the first compatible block; they bypass the N budget.
- Rotational tasks inside a Daily list are selected in list order and cycle back to the beginning after completing the cycle.
- Rotation advances on completion, not simply on being scheduled.
- A Daily list may specify a rotational allowance (e.g. two rotating exercise tasks per day). These count toward the block's N for ordinary/rotational automatic allocations; mandatory daily tasks do not.
- If no compatible block for mandatory daily tasks exists, generate a Dailies block only when needed and place unallocated daily tasks there once. Do not duplicate already allocated daily tasks.
- Example: Exercise contains Stretching (Daily), Abs, Chest, Shoulders, Back (Rotational). With allowance 2 and both completed each day: day 1 = Stretching + Abs + Chest; day 2 = Stretching + Shoulders + Back; day 3 cycles to Abs + Chest.
- An unfinished rotational occurrence remains pending; a missed mandatory Daily occurrence expires for that calendar date and is recorded as missed instead of creating duplicate tasks tomorrow.
- A regular one-off task is permanently completed; recurrent rotation must never turn ordinary tasks back into pending work accidentally.

### 6.3 Postponement, missed work and manual moves

- Mandatory Daily tasks offer **Skip today** in place of postponement. Mark today's occurrence skipped and incomplete, remove it from the active checklist and keep it excluded on refresh. Tomorrow gets one fresh occurrence.

- Unfinished ordinary/rotational tasks remain pending and can be reallocated into the next available compatible block, including a subsequent day.
- Explicit Postpone until Tomorrow removes the task from today's active plan, places it in a dedicated section and excludes it from today's recalculation.
- Postponed tasks keep top-of-list precedence for tomorrow; their originating list's vertical queue is normally held by the pending head.
- The owner can manually add a lower task as a replacement without changing queue order. Postponed tasks retain their precedence for tomorrow.
- Drag/drop to a later compatible block today is not the same action as postponing until tomorrow.
- If no compatible future block exists, keep the task pending in its originating list; the Needs Attention section alerts the owner rather than losing it.
- Restored ordinary tasks are inserted at the top of the original list at the same precedence as postponed tasks.
- Pending state and daily occurrence records must be distinguishable from board task definitions.

### 6.4 Recalculation, rollover and stability

- Generate the day's plan at local midnight from the assigned template, eligible tasks, committed rotation progress and pending/postponed state.
- If rollover did not run (app closed, infrastructure unavailable), generate or recover the correct day's plan on the next launch/synchronization without duplicating allocations.
- For intervening dates without plans, record missed mandatory occurrences once. Preserve existing plans, completions and unfinished work. Do not reconstruct ordinary allocations or advance rotations for missing days. Generate today's plan directly.
- Completion does NOT automatically refill a vacated slot. The daily N represents workload assigned, not an endlessly replenished queue.
- Pending, completed and postponed automatic ordinary and rotational assignments count toward their block's N for the day, including after refresh. Mandatory Daily tasks and extra manual additions do not count toward N.
- Manual addition may exceed N.
- Explicit refresh reconciles board changes and fills unused capacity, including slots freed by deletion or loss of eligibility. Preserve compatible assignments. Repeated refreshes with unchanged inputs leave the plan unchanged.
- Do not re-add items explicitly postponed until tomorrow during same-day recalculation; do not undo manual order, manual placement or completed progress.
- A manual refresh is a deliberate action; do not continuously regenerate or replenish the plan on a timer. This supersedes the previously discussed one-minute automatic recalculation.
- Synchronizing task state across devices is separate from recalculating the daily plan.
- Future ordinary plans are not generated in advance; future dates display scheduled/deadline information. Past records and assigned templates should remain available consistently.
- Use a consistent configured timezone, initially Asia/Kolkata, for local dates, midnight rollover and history. A different timezone should be configurable if needed.
- Simultaneous launches, repeated refresh requests and device sync must not cause duplicate daily plans, occurrences or completion records.

### 6.5 Schedule for Today

- Separate fixed-time commitments and relevant deadline tasks from ordinary block allocation; do not show the same task twice in today's active plan.
- On-day scheduled tasks display start/end time; due-time tasks display, for example, Before 18:00; all-day deadlines display Due today.
- Fixed-time/time-specific entries take precedence; other deadline entries use numerical priority weights, higher first. Exact ordering/tie-breaks should be deterministic.
- Ordinary deadline tasks appear on their due date, not automatically in advance; Upcoming This Week previews future items.
- Overdue deadline tasks remain highlighted until complete. Tasks without a deadline are pending, not overdue.
- Show unfinished commitments from past scheduled dates under **Missed** in Schedule for Today until completed, rescheduled or deleted. Preserve the original window and keep them out of automatic blocks. If a deadline also applies, show its status on the same entry. Only a passed deadline makes a task overdue.
- Overlapping scheduled commitments are displayed together in their time order; no collision prevention or automatic schedule optimization is required.
- Fixed-time commitments do not resize count-based blocks.
- Deadline/schedule entries maintain the same task card completion and subtask rules as other tasks.
- Habit reminders can appear in a separate subsection when needed (see section 7.5).

### 6.6 Supplementary panels

**Postponed until Tomorrow**
- Show tasks explicitly deferred from today, with source list.
- At the next midnight, these tasks become eligible again; retain their priority.

**Needs Attention**
- Show neglected boards/lists with incomplete work, including unmapped lists.
- Count days since last task completion, with configurable warning threshold. Newly tracked/never-completed lists need a sensible baseline.
- Encourage revising template mappings or manually selecting overlooked tasks; do not automatically force these ordinary tasks into a daily block.
- Allow navigation to the originating board/list.

**Upcoming This Week**
- Show upcoming deadlines and scheduled commitments in the week, with dates/times and task navigation.
- This is a preview, not a future daily allocation plan.

## 7. Habit Streaks

### 7.1 Scope and tracking

- Any Regular or Daily list can be marked as a habit.
- Track activity using that list's actual task allocations and completion records, not duplicate habit entries.
- Enable/disable tracking from list settings in Boards or by selecting/removing lists in Habit Streaks.
- Disabling tracking preserves historical data and does not change the list or its scheduling behavior. Re-enabling can use the available historical records.
- Track the completion of tasks directly from Boards, Daily Tasks, Calendar or widgets consistently.

### 7.2 Display

- Desktop: one yearly contribution-style heatmap per habit; navigate years.
- Mobile: monthly calendar-style heatmap; navigate months and years.
- Display habit/list name, current streak prominently, longest streak in smaller type and useful completion indicators.
- Heatmap intensity reflects number of completed tasks on a date (darker for more); distinguish neutral/unallocated, missed, partial and successful states clearly enough that color alone is not required.
- Selecting a day opens a detail view of completed and missed/allocated tasks for that date.
- Use historical completion records, not the present state of active task cards, to calculate progress.

### 7.3 Per-habit settings

Each habit has a settings menu to independently configure:
- Enable/disable tracking.
- Daily success criterion: any task completed, all assigned tasks completed, or minimum N tasks completed (N configurable).
- Streak mode: calendar days or scheduled days only.
- Show daily reminders toggle.
- Recalculate historical streaks from available completion and allocation data when criteria change (proposed default).
- Current day is not treated as missed until local midnight.

### 7.4 Streak and history behavior

- A successful day satisfies the configured criterion.
- Allocated but insufficient completed tasks = missed at the end of the day.
- Calendar-day mode requires meeting the target each calendar day, even if no allocation exists.
- Scheduled-day mode treats a day with no allocation as neutral and does not break the chain. A direct completion from Boards counts as activity even if the task was not allocated; include this in that day's evaluation.
- A postponed task is not treated as completed.
- Undo/restoration or permanent deletion updates historical totals and streaks.
- Preserve recurring occurrence history while keeping the original card reusable.
- If a tracked list is deleted, warn and cascade deletion of its tracked history.
- Determine successful days from stored allocations/completions, not a list's current size. The exact definition of "all assigned" for manually postponed tasks and historical days with no allocation is a focused review question.

Example: a CDS list configured for scheduled-day streaks is completed on Monday and Wednesday, with no allocation Tuesday. Its scheduled-day streak is two successes rather than being broken by Tuesday. For calendar-day mode, Tuesday would break the streak.

### 7.5 Habit reminders in Daily Tasks

- If a calendar-day habit needs work but does not have sufficient tasks allocated to meet today's target, show a reminder within Schedule for Today, grouped separately from timed commitments.
- If mandatory daily task definitions have no compatible block, allocate them to the Dailies block instead; do not duplicate those entries as tasks in the schedule.
- Scheduled-day habits with no allocated work do not need reminders; their day is neutral.
- Do not add extra ordinary work automatically to force a habit target. The reminder links to the source list so the owner can manually add/complete work.
- Show relevant progress (e.g. 1/2 completed), and clear the reminder once the goal is met.
- Respect the per-habit Show daily reminders toggle.
- These in-app reminders are distinct from configured Android task notifications/alarms.

## 8. Calendar

Calendar is a secondary, low-priority visualization of time-sensitive commitments, not a replacement for the Daily Tasks checklist.

- Provide standard Day (hourly), Week and Month views, previous/next navigation and a Today control.
- Show scheduled commitments at their actual time windows and due-time deadlines at their due times. Use an all-day section for date-only deadlines.
- Distinguish scheduled commitments and deadlines visually.
- Exclude ordinary unscheduled tasks, mandatory dailies, rotational tasks, habit reminders and ordinary template blocks. This supersedes the earlier idea of displaying all optionally timed blocks on the calendar.
- Clicking an entry opens the shared task card. Edits and completion synchronize with all views.
- Allow creation of a scheduled/deadline task directly from a selected date/time, with selection of its destination board/list.
- Completed scheduled/deadline tasks remain on the calendar as completed historical entries; overdue deadlines remain highlighted until complete. Deleting a task removes its calendar entry.
- Show overlapping commitments without enforcing conflict rules.
- Show a lightweight day-template indicator and allow assignment/change of the date's template from the calendar (useful addition accepted as part of the proposed view).
- Google/Outlook synchronization, drag-to-reschedule, additional calendar customization and sophisticated recurring-event rules are deferred. Existing task recurrence and its reminders remain in scope.

## 9. Completed Tasks

### 9.1 History

- Dedicated view of completed tasks, grouped by completion date, newest first.
- Each entry shows title, origin board/list, completion date/time, type (ordinary/daily/rotational), relevant labels and task details.
- Search by title; filter by board, list, task type and date range.
- Load long histories progressively; do not require downloading all historical rows at once.
- Store completion records separately from task definitions, including independent records for recurring occurrences.
- Preserve the historical task title and origin identity at completion so later renames or moves do not silently rewrite the history.
- Completion from any view or supported widget produces equivalent records.
- Protect against duplicate completion attempts across devices.

### 9.2 Restore / undo completion

- Restore a completed ordinary task to the top of its original list, at the same precedence as postponed tasks; mark it incomplete and make it eligible for allocation.
- Preserve description, labels, deadlines and existing checklist progress; allow reopening subtasks if needed.
- If the restored task's due date has passed, mark it overdue and include it in Schedule for Today.
- If an eligible assignment already exists, reuse it rather than creating another one.
- If the original list is absent and the record remains accessible, prompt for destination board/list.
- Renamed lists retain their identity and permit normal restoration.
- If no compatible block exists, leave it pending on its board and allow manual scheduling.
- For recurring tasks, undo only the selected occurrence, not the underlying task definition or all other occurrences.
- Undo today's occurrence should make that occurrence incomplete again; undoing a historical occurrence should not create an additional task for today.
- Recalculate affected habit progress/streaks when completion is reversed.
- Undo a historical rotational completion without rewinding current rotation and invalidating subsequent completed work.
- Provide a temporary Undo action immediately after completion, where supported. A restored task can be completed again.
- Permanent deletion requires confirmation and cascades to relevant history and habit statistics; distinguish removal of a completion occurrence and deletion of the entire task.
- Defer bulk restoration/deletion, history export UI, advanced productivity reports, editing historical completion dates and recycle bin.

## 10. Item-specific reminders and Android delivery

### 10.1 Shared reminder configuration (web and Android)

A task can have multiple independently configured reminders.
- Trigger on a specified time N days before its scheduled/deadline date, or on that day at a specific time.
- Tasks with no scheduled/deadline date may have an absolute date and time reminder.
- Each reminder has type Notification or Alarm and its own enabled status.
- Daily or rotational recurring tasks can use a one-time reminder or follow the task's actual repetition pattern.
- Permit several reminders on the same date and a mixture of types.
- Editing the anchor date/time recalculates relative reminders.
- Warn about a trigger already in the past rather than unexpectedly firing an old alert.
- Completion/deletion cancels outstanding reminders for the relevant task/occurrence. Restore only future reminders, not elapsed ones.
- Postponing/planner movement does not change a deadline-relative reminder unless its anchor date changes.
- Dismissal or snoozing is not completion.
- Use consistent configured timezone and correct local date boundaries.
- If a task has both a scheduled date and deadline, provide an unambiguous reminder anchor choice or deterministic documented rule.

Example: a report due 30 December at 18:00 can have notification reminders three days before at 09:00, one day before at 20:00 and on the day at 08:00, plus an alarm on the day at 17:30.

### 10.2 Web scope

- Web app supports creating, editing and viewing reminder configurations and relevant in-app indicators.
- No web alarm delivery, native widget functionality or direct notification completion is needed.
- Web push/system notifications are optional later; do not block the initial web deployment on them.
- Reminder data must be available via the shared backend for the eventual Android app to deliver.

### 10.3 Android target

- Android only. No iOS implementation required.
- Use the responsive web interface packaged as an installable Android app where practical; implement native functionality for alarms, background work and widgets.
- Tapping a notification/alarm opens the appropriate task card.
- Alarm snooze interval is fixed at 10 minutes.
- Do not implement marking tasks complete directly from notifications in the initial Android version.
- Handle permission denial, device sleep/restart and platform scheduling restrictions gracefully. If exact alarm permission is denied, explain the limitation and offer standard notifications where possible.
- Android delivery must not falsely promise exact alarm or instantaneous cross-device behavior when permissions, synchronization, connectivity, OS power management or launcher limitations intervene.
- Installable APK for personal use is sufficient initially; Play Store distribution is not required.

## 11. Native Android home-screen widgets

Native widgets are separate from web views and are an important later release.

### 11.1 Daily Tasks widget

- Display today's pending tasks grouped by their allocated blocks.
- Vertically scrollable/resizable where supported by Android and the launcher.
- Complete ordinary/simple task occurrences directly from an interactive check control without opening the full app. Update shared state and widget after the action.
- If a task has incomplete subtasks or an action requires details, launch the application directly into the corresponding task card. Tapping its title also opens the card.
- Do not bypass subtask completion gates or produce duplicate completions.
- Support optional display of Schedule for Today.
- If nothing remains, display a clear completed/empty state.
- For small widgets or constrained launchers, provide a way to open the full daily view. Do not attempt to replicate full board/planner editing within widgets.
- Suggested settings: select visible blocks, hide completed tasks, multiple widget sizes/instances.

### 11.2 Habit Streaks widget

- Display selected/all tracked habits in a vertically scrollable compact view where possible.
- Show current streak and smaller longest streak; indicate whether today's target is satisfied.
- No heatmaps needed.
- Tap to open the Habit Streaks page or relevant habit.
- Suggested settings: choose and reorder visible habits, multiple widget sizes/instances.

### 11.3 Widget synchronization and fallback

- Refresh on relevant local actions, new-day generation, app synchronization and supported background/push events.
- Display the last synchronized data if temporarily offline, with a clear stale/error state where appropriate.
- Do not claim strong real-time guarantees for remote web edits. Use reasonable background sync and refresh on launch.
- If offline writes are supported later, queue them durably and deduplicate upon reconnection. Full offline-first synchronization is otherwise out of scope; do not report completion as successful when an unsaved request failed.
- Provide Undo where platform capabilities permit, or allow restoration through the app.
- Widgets must operate without compromising authentication and must not store backend service-role credentials in client code.

## 12. Initial technical direction and non-functional requirements

### 12.1 Technology and deployment

The agreed direction is a single repository and shared Supabase backend, not a separately hosted always-on server. These are explicitly selected as a starting point, subject to refinement if implementation reveals a material blocker.

| Layer | Preferred choice |
|---|---|
| Web interface | React + TypeScript + Vite, responsive SPA |
| Styling/components | Tailwind CSS + shadcn/ui (or compatible accessible components) |
| Drag/drop | dnd-kit (or suitable equivalent) |
| Data fetching/caching | TanStack Query |
| Navigation | React Router |
| Calendar | FullCalendar or equivalent free compatible library |
| Date handling | date-fns or suitable timezone-aware tooling |
| Shared backend | Supabase Auth, PostgreSQL, APIs, Edge Functions, Cron |
| Scheduling engine | Testable TypeScript domain module executed server-side |
| Static hosting | Cloudflare Pages; Render Static Sites is an acceptable alternative |
| Android app | Capacitor, reusing responsive web interface |
| Native widgets | Kotlin + Jetpack Glance |
| Native reminders | Kotlin, Android AlarmManager and supporting APIs |
| Background sync | Android WorkManager; optional Firebase Cloud Messaging if needed |
| Version control | Single private GitHub repository |
| Local workflow | Codex VS Code extension, agent skills, local Markdown tickets |

Do not require a separately hosted FastAPI/Express service, external queues, Redis, microservices or Kubernetes for initial personal usage.

### 12.2 Free-tier hosting and operations

- Target zero ongoing hosting cost for personal usage, within provider free-tier allowances.
- Use static web hosting and managed backend services; avoid unnecessary always-on servers.
- Account for free-tier pausing, quotas and lack of guaranteed uptime. Do not treat free hosting as a production SLA.
- Provide fallback plan generation on next access rather than relying exclusively on a midnight scheduled job.
- Document initial setup, migrations, environment configuration, hosting, Android build/install and recovery.
- Provide a simple data export/backup procedure. Full analytics/history export UI is deferred.
- Do not hardcode personal account credentials, secrets, service-role keys or deployment tokens in client code or repository.
- A custom domain, paid infrastructure and Play Store publication are optional future decisions.

### 12.3 Data integrity and security

- Single authenticated owner initially, with private data and appropriate access policies (e.g. Supabase Row Level Security).
- Disable or restrict unnecessary public registration; ensure access is limited to authorized users.
- Model stable IDs, explicit ownership and referential relationships. Use version-controlled database migrations.
- Keep task definitions, planner allocations, recurring occurrences, completion records, reminders, habit settings and template/rotation state separate where required.
- Server-side authoritative scheduling and completion operations; do not implement different scheduling rules independently in each client.
- Use atomic transactions/constraints for operations that update task status, completion history, rotation and daily allocation. Ensure repeated requests are safe and concurrent devices cannot double-complete a task or create duplicate plans.
- Keep date/time handling explicit; local date and absolute timestamp are different concepts.
- Apply security and data-integrity safeguards from the start, not after expanding to mobile.
- Reminders and widget authentication use least privilege and secure storage; no privileged backend key on a client.

### 12.4 Quality and agent implementation

- Use an ordinary modular architecture with clear seams for scheduling, recurrence, completion/history and reminders; no unnecessary abstractions.
- Type safety, linting, automated tests and working build checks are required.
- Test business behavior through public module boundaries, not solely through implementation details.
- Use browser-level verification for important UI flows (including keyboard/touch alternatives), and real Android device testing for native widgets/alarms.
- Include observable errors and recovery paths for failed network actions and invalid configuration.
- Keep documentation and task status current. Agents should not silently expand product scope.
- Do not require the owner to manually supervise each internal coding step; request input only for material product decisions, provisioning, permissions or unresolved blockers.

## 13. Release plan and acceptance gates

The following are **release milestones**, not four monolithic tickets. The repository's implementation-spec and ticket workflow should refine them into coherent vertical slices with dependencies and acceptance criteria. Implement enough foundations in early releases to avoid replacing storage later.

| Release | Scope | Usable outcome |
|---|---|---|
| 1 — Core web | Authentication and schema; Boards/lists/cards/subtasks; completion and occurrence storage; Daily Tasks; templates; allocation, manual moves, postpone, refresh, rollover; essential deadline schedule and persistence. | Owner can capture tasks and use automatically generated daily checklists on desktop and mobile browser. Deploy before expanding. |
| 2 — Complete web | Completed Tasks UI and restoration; Habit Streaks and settings; supplementary panels not delivered in R1; Calendar; reminder configuration; backup/export procedure and remaining UI polish. | Full intended web workflow is usable, with durable history and configured reminders ready for Android. |
| 3 — Android | Capacitor packaging, authentication and shared backend; native notification and alarm delivery, 10-minute snooze, native permissions and synchronization. | Owner can install APK and receive item-specific reminders. |
| 4 — Native widgets | Daily Tasks and Habit Streaks widgets; native state/auth integration, action handling, background updates and device tests. | Owner can see tasks and streaks on home screen and complete simple tasks without launching the app. |

Do not hold Release 1 back for nonessential calendar polish, native alarms, native widgets, analytics or collaboration features. Habit tracking should be designed and completion records captured from the beginning, even if the heatmap UI ships later.

### 13.1 Representative acceptance scenarios

These are cross-cutting product checks, not the full technical test plan.

| ID | Scenario | Expected result |
|---|---|---|
| A01 | Create a task in a mapped regular list, then generate today's plan. | Eligible task appears in the correct block according to the configured queue order. |
| A02 | Two Work blocks, N=3, four populated lists. | The second block continues the first block's circular allocation; no duplicate tasks. |
| A03 | A contributing list is empty. | Scheduler continues with the next eligible list. |
| A04 | Daily Stretching plus two rotation tasks. | Stretching appears once, outside the N budget; rotating tasks are selected sequentially. |
| A05 | Mandatory daily task has no compatible block. | One automatic Dailies block contains it, with no duplicate occurrence. |
| A06 | Complete task today. | Removed from relevant active views; record created once, rotation updated; no automatic replacement. |
| A07 | With N = 3 and three automatic assignments, postpone one and refresh twice with more eligible work available. | Two remain active. The postponed task retains tomorrow's priority and no automatic replacement appears. Manual addition remains available. |
| A08 | Manually add extra tasks and reorder a block, then refresh. | N may be exceeded; explicit order and placement persist. |
| A09 | Change to exam-prep template. | Pending work reorganizes, manual work is retained where compatible or postponed, history unchanged. |
| A10 | A deadline-only task appears today. | It appears in Schedule for Today, not as a duplicate ordinary block entry. |
| A11 | Two timed commitments overlap. | Both appear without automatic collision prevention. |
| A12 | Task with incomplete checklist is marked complete. | Expanded card opens; parent completion is blocked until all checklist items are checked. |
| A13 | Move a Daily task to Regular list. | Warning and confirmation precede loss of recurrence behavior. |
| A14 | Complete recurring activity on two dates. | Two occurrence records; reusable task still available; streak uses correct history. |
| A15 | Scheduled-day habit has a neutral unallocated day between successes. | Neutral day does not break scheduled-day streak. |
| A16 | A calendar-day habit has insufficient allocation. | Habit reminder appears if enabled and clears on meeting target. |
| A17 | Restore an ordinary task from history. | Task returns at top of source list; completion reversal updates history/streak; no duplicate. |
| A18 | Delete a board/list/task after confirmation. | Related allocations, references and affected history/reminders are removed according to cascade rules. |
| A19 | Midnight job misses execution or two devices open simultaneously. | Correct local-date plan is recovered/generated once without duplicates. |
| A20 | Change deadline after scheduling reminders. | Relative reminders, Calendar and Schedule for Today reflect new due date. |
| A21 | Complete simple task in Android widget. | Shared completion state and widget update; a task with incomplete subtasks opens the card instead. |
| A22 | Snooze alarm. | Native app attempts a 10-minute snooze without completing the task, subject to granted permissions. |
| A23 | Skip a mandatory Daily task, refresh and roll over. | Today's occurrence stays skipped and incomplete. Tomorrow has one fresh occurrence. |
| A24 | Leave Monday's meeting incomplete without a deadline. | Tuesday shows it once under Missed, with Monday's window and no overdue flag. |
| A25 | Move a dated ordinary task to a Daily List. | Cancel preserves the task and dates. Confirm removes incompatible dates and converts the task to rotational by default. |
| A26 | Tuesday and Wednesday plans were never generated. Reopen twice on Thursday. | Record missing mandatory occurrences once, create no ordinary allocations for the gap and recover one Thursday plan without advancing rotation for the gap. |

## 14. Targeted review topics for grill-with-docs

Review status: Items 1–6 and the Release 1 recurrence rules in item 7 are resolved in §§4–6 and 14.1–14.2. Use these decisions over the original questions below. Defer restoration tie-breaks, habits, optional panels, reminder configuration and history controls to Release 2. Choose deterministic schedule tie-breaks, UI defaults and technical interfaces during the relevant implementation phase.

The product decisions above reflect the latest discussions. Earlier time-based splitting, fixed-capacity time fitting, automatic minute-by-minute recalculation and future ordinary-plan generation were superseded. Do not reopen them casually.

The following are narrow decisions not fully specified, or suggested defaults rather than individually confirmed requirements. Resolve only those that materially block the next release, preferably with a recommended answer and a small scenario. Record the rest for later implementation.

1. **Rotation state with partial/out-of-order completion.** Define exactly how the persistent horizontal cursor progresses when several tasks were allocated from the same or different lists but only some are completed; avoid starvation, lost pending heads and accidental progress due only to allocation.
2. **Daily list allowance and N.** Confirm whether a Daily list's daily rotational allowance is a limit, reserved quota, or contribution target when several Daily lists compete with regular lists for N, and whether it is per day or per compatible category across blocks. Mandatory daily tasks are always outside N.
3. **Carryover vs explicit postponement.** Specify when a normal incomplete task transfers to a later same-day block (e.g. explicit move/recalculation, or at a block's optional end). No ongoing automatic refill or timed task fitting. Explicit postponement until tomorrow remains excluded today. Clarify whether a user explicitly adding a later task bypasses or also changes the pending queue.
4. **Manual refresh and vacancies.** Resolved in §6.4 and A07. Completion and postponement both consume the original automatic slot for the day.
5. **Blank template/mandatory routines.** Decide whether automatic Dailies and calendar-day habit reminders still appear on a manual day, given the intent to provide a blank canvas.
6. **Mapping and template semantics.** Finalize stable block-category IDs, whether list mapping is one category or multiple categories, template overrides of list selection/order, and behavior if mappings are removed. Product default is a single optional list category with per-template compatible-list ordering.
7. **Recurrence and restoration.** Define recurrence occurrence identity, checklist reset on future occurrences, tie-breaking among restored/postponed heads, and how to prevent duplicate recurring completions when completed from Boards without an existing plan.
8. **Habit calculations.** Clarify how all-assigned success treats postponed work, no-allocation/direct-completion days, retrospective criteria changes, disabled intervals and historic list moves. Keep a distinction between neutral, missed and successful days. Define intensity thresholds and streak length units/labels.
9. **Needs Attention.** Pick a default warning threshold and baseline for newly created or never-completed lists; avoid flagging genuinely empty/completed lists. Choose how to aggregate board-level neglect.
10. **Deadline and reminder details.** Define due-date versus event-start anchor when both exist, ordering of fixed-time and due-time entries, overdue order/tie-break, upcoming-week boundary, and recurring reminder pattern for a rotational item whose date depends on completion. The flow remains time-specific first, then higher priority.
11. **History deletion and restoration.** Confirm the exact scope for deleting an individual recurring completion record versus the whole task definition; preserve the accepted cascade behavior for permanent task/list/board deletion and destination-list fallback if a record still exists.
12. **UI defaults and platform limitations.** Choose mobile breakpoints, responsive board/card layouts, color/label scope, optional widget customization, widget fallback interactions, and Android version/device target as needed.
13. **Technical boundaries.** Decide exact schema, transaction interfaces, API contracts, auth/owner provisioning, timezone handling, daily cron fallback, secure Android session integration and backup/restore procedure. Avoid unnecessary implementation choices before their release.

These topics are not an invitation to repeat the full product interview. Proceed with documented assumptions for low-impact, reversible choices and revisit only if testing or implementation exposes a problem.

### 14.1 Confirmed Release 1 clarifications

- **Horizontal rotation (§6.1).** Resume from the earliest unfinished automatic regular assignment (see §14.2). Manual additions and unallocated Board completions do not advance horizontal rotation. Unfinished tasks retain queue positions.
- **Vertical rotation (§6.2).** Skip tasks already completed in the current cycle. With allowance two, completing Chest but leaving Abs unfinished makes Abs and Shoulders next. Each Daily List has a cycle boundary setting. With Abs, Chest and Back and allowance two, after completing Abs and Chest on Monday, Tuesday selects Back alone in finish-cycle mode or Back and next cycle's Abs in wrap mode. Selection alone never commits progress.
- **Allowance (§6.2).** Place mandatory tasks outside N, then alternate eligible Daily Lists within N up to their individual daily maxima, then fill remaining slots from Regular Lists. Regular Lists may receive zero slots. Unused allowance carries across compatible blocks on the same date only.
- **Block timing (§6.3).** Optional times never trigger reassignment. Pending tasks stay in place between explicit changes, manual recalculation and local midnight rollover.
- **Mapping (§5.3).** A list has at most one category. Templates control inclusion and order. Include newly mapped lists in compatible templates by default unless explicitly excluded. Unmapping ends automatic eligibility and preserves tasks and history. Horizontal progress is shared across templates by category.
- **Blank days (§5.3).** Suppress automatic ordinary and rotational selections. Keep mandatory tasks in Dailies when needed, retain Schedule for Today and show applicable habit reminders once available.
- **Occurrences (§4.4).** Checklist progress belongs to the occurrence. Unfinished rotational work and postponed ordinary work retain progress. Each new daily occurrence or rotation cycle starts fresh. Board completion reuses or creates the applicable occurrence. Allow at most one completion per recurring task per local date.
- **Dated work (§6.5).** Skip scheduled or deadline-bearing tasks during automatic ordinary allocation. Allow manual early selection and completion. Show a single active entry with both properties when applicable, and retain overdue deadlines until completion.

### 14.2 Confirmed partial completion and Undo examples

Today's automatic allocation is A1, B1, C1 in that order. The same three Regular Lists remain eligible tomorrow with N = 3.

| Today's completions after any Undo | Tomorrow's allocation |
|---|---|
| None | A1, B1, C1 |
| A1 | B1, C1, A2 |
| A1, C1 | B1, C2, A2 |
| A1, B1 | C1, A2, B2 |
| A1, B1, C1 | A2, B2, C2 |

## 15. Explicitly deferred / out of scope

- Automatic task duration estimation, automatic task splitting, non-splittable flags, complex time-fit scheduling and automatic collision resolution.
- Continuous replacement of completed tasks or automatic one-minute plan regeneration.
- Public multi-user product, team collaboration, comments, attachments, integrations, advanced automation and custom workflows.
- Calendar sync with external providers; advanced calendar editing/customization.
- Recycle bin, bulk history operations, historical completion date editing, sophisticated analytics.
- Full offline-first synchronization and conflict-resolution system.
- Native web alarms/home-screen widgets, direct notification task completion, iOS app, Play Store publication and paid hosting at the outset.
- Separate always-on backend, microservices, Redis, external queue system or Kubernetes.

## 16. Handoff procedure

1. Save this document as `docs/PRD.md` in the project repository and commit it.
2. Set up the selected Matt Pocock skills for the Codex VS Code extension at project scope, using local Markdown issue tracking and a single domain context.
3. Run `$grill-with-docs` using this document as the agreed product baseline; focus on section 14 rather than redoing requirements discovery.
4. Record the agreed glossary and architecture decisions using the skill's current conventions.
5. In the same planning session, use `$to-spec` to produce the implementation-ready specification and `$to-tickets` to create dependency-aware, independently verifiable slices. Prioritize release 1; do not generate an enormous tracker before coding.
6. Implement the next ready ticket in a focused Codex session, with relevant tests and review. Track actual results and unresolved blockers.
7. Deploy each useful release, test it in real use, then adjust the specification if necessary.

The PRD is the product baseline; the future implementation specification determines the precise algorithms, schema and tests. The owner should approve material changes to product behavior before agents broaden the scope.

