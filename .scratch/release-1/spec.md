# Release 1 — Core web dashboard

Status: ready-for-agent

## Problem Statement

I keep work for several responsibilities in separate queues. Rebuilding a checklist every morning takes time, favors whichever list I opened first and makes it easy to lose unfinished routines. I need a manageable daily plan that respects my changes, works on my phone and laptop, and stays accurate when I finish work out of order or miss a day.

## Solution

Ship a private responsive web app for one owner. Capture work in Boards, configure reusable Day Templates and open directly into Daily Tasks. Each local day gets one saved Daily Plan with ordered Blocks, a separate Schedule for Today and a Postponed until Tomorrow section. Completing work from either view updates the same records. Deploy this workflow before expanding the product.

## User Stories

1. As the owner, I want to sign in and out on either device, so that my data stays private.
2. As the owner, I want today's saved checklist on launch, so that I can resume without rebuilding it.
3. As the owner, I want to create, rename, select and reorder Boards and Lists, so that I can organize different responsibilities.
4. As the owner, I want quick capture at the bottom of a List, so that recording a Task takes only a title.
5. As the owner, I want descriptions, reusable colored labels, priority and progress on cards, so that I can recognize work at a glance.
6. As the owner, I want incomplete subtasks to block completion, so that I cannot accidentally finish partial work.
7. As the owner, I want to reorder and move cards across Lists and Boards without requiring drag gestures, so that I can manage queues on any device.
8. As the owner, I want warnings before losing recurrence or dates, so that moving a card cannot silently change my commitments.
9. As the owner, I want to confirm permanent deletions and see their consequences, so that I can protect my history.
10. As the owner, I want to map a List to a Block Category or leave it unmapped, so that I can maintain an optional backlog.
11. As the owner, I want to configure Daily Lists with mandatory and rotating activities, so that routines coexist with one-off work.
12. As the owner, I want to set a rotational allowance and cycle boundary per Daily List, so that I control how often activities repeat.
13. As the owner, I want reusable ordered Blocks with names, targets and optional times, so that my checklist reflects my routine.
14. As the owner, I want to select and order contributing Lists independently of Board layout, so that each template can prioritize different responsibilities.
15. As the owner, I want weekday defaults and date overrides, so that an exceptional day leaves my usual routine intact.
16. As the owner, I want a blank manual day, so that I can choose my workload while keeping mandatory routines and commitments visible.
17. As the owner, I want Horizontal Rotation across Blocks and dates, so that eligible Regular Lists take turns.
18. As the owner, I want unfinished assignments to retain precedence, so that completing later work cannot bury an earlier Task.
19. As the owner, I want mandatory work once each day even without a matching Block, so that template gaps cannot hide it.
20. As the owner, I want rotating activities to retain partial progress, so that I can resume an unfinished occurrence.
21. As the owner, I want to add, move and reorder work manually, so that I can adapt today without changing tomorrow's queue.
22. As the owner, I want to postpone work and see what I deferred, so that it stays out of today's automatic selection.
23. As the owner, I want to skip a mandatory activity for today, so that it does not accumulate tomorrow.
24. As the owner, I want explicit refresh to reconcile changes without replacing completed or postponed work, so that my workload stays bounded.
25. As the owner, I want to complete from Boards or Daily Tasks and immediately undo a mistake, so that both views remain accurate.
26. As the owner, I want deadlines and scheduled windows on ordinary work, so that I can distinguish due dates from appointments.
27. As the owner, I want to see overlaps, overdue deadlines and missed commitments, so that unresolved dated work stays visible.
28. As the owner, I want to select future dated work early, so that I can finish ahead of schedule.
29. As the owner, I want to navigate dates and inspect saved plans, so that I can review past assignments and preview commitments.
30. As the owner, I want automatic rollover and recovery after downtime, so that I can start the day without manual repair.
31. As the owner, I want simultaneous device actions to be safe, so that retries cannot duplicate work.
32. As the owner, I want clear save failures and retry options, so that I know which changes reached the server.

## Implementation Decisions

### Application and ownership

- Use a single React, TypeScript and Vite SPA. Use React Router, TanStack Query, accessible Tailwind-based controls and touch-capable drag and drop with menu alternatives. Keep Boards, Daily Tasks and template editing in the same application. Share card details and completion controls.
- Use Supabase Auth with a provisioned owner and closed registration. Enforce ownership on reads and writes, including nested references, with PostgreSQL row-level security and authenticated server checks. Derive owner identity from the session. Restrict scheduled operations to trusted server execution. Never ship privileged credentials to the client.
- Keep planning and completion authoritative on the server per ADR 0001. Use a TypeScript planning module in Supabase Edge Functions and atomic PostgreSQL operations. Keep queue editing, planning and completion as responsibilities within this backend. No separate service or background queue is needed.
- Launch on Daily Tasks. Desktop uses a main checklist and side panels. Mobile places the collapsible schedule above expanded Blocks and postponements below. Provide date navigation, template selection and Refresh. Boards use horizontal selectors and Lists with one vertical workspace scroll. Support keyboard access, touch, visible focus, loading, empty and error states.

### Stored facts and operations

- Use versioned migrations, stable identities, ordered positions, owner-scoped relationships and validated references. Store owner timezone, Boards, Lists, Task definitions, checklist definitions, labels and ordinary progress. A List owns its type, optional category and Daily List settings. Tasks retain their source List, order, recurrence kind and applicable dates.
- Store categories, reusable templates, ordered Block definitions, eligible List order and exclusions, weekday assignments and date overrides. Save the chosen template identity and a dated snapshot of its configuration so later edits cannot rewrite past plans.
- Per ADRs 0002 and 0003, keep dated Blocks and assignments distinct from Tasks. Preserve source List, local date, Task or occurrence identity, original automatic sequence, charged Block, current placement and order, manual edits and disposition. Retain completed, skipped and postponed facts even when hidden. Preserve the originating List for historical evaluation after moves.
- Store mandatory occurrences by Task and local date and rotational occurrences by Task and cycle. Preserve occurrence checklist progress and cycle membership across dates. Record completion time as an instant plus owner-local date, Task identity, occurrence where applicable, type, title and origin Board/List snapshot. Reversal removes the completion from effective history. Keep enough information to distinguish a direct completion from allocated work.
- Expose authenticated reads for workspace, card details, templates and dated plans. Support edits, moves, deletes, template assignment, ensure-today, explicit refresh, manual placement, postpone, skip, complete and immediate Undo. Return saved state or affected identities and revision for refetch. Undo targets the exact completion. A recurring completion identifies the intended date or occurrence so a retry cannot complete the next cycle.
- Serialize conflicting writes per owner. For planning, read a consistent snapshot and commit the result only if its revision still matches, retrying stale calculations from fresh state. Apply related changes in one database transaction. Enforce one plan per owner/date, one assignment per work item per plan and one effective completion per ordinary Task or occurrence. Also enforce one effective completion per recurring definition per local date.
- Deduplicate retried mutations using a stable request identity. Return the original result for a retry. Reject stale conflicting edits with a recoverable conflict and current state. Retain failed input and show retry or reload actions. Refresh cached reads after writes, on focus and on reconnect. Synchronization must never trigger a same-day reallocation by itself.

### Boards and completion

- Append new and menu-moved Tasks unless positioned explicitly. Cards show useful label, date, priority, recurrence, planner and checklist indicators. Open details on card selection. An incomplete checklist opens on a completion attempt. Require explicit parent completion after the last required check. Validate again on the server.
- Ordinary Tasks leave the active queue on completion. Keep recurring definitions reusable. From Boards, resolve or create the applicable occurrence even without an allocation. Never invent an assignment for direct completion. New occurrences start unchecked. An unfinished rotational occurrence and a postponed ordinary Task retain progress.
- Immediate Undo restores original progress and any applicable assignment, reverses the effective completion and recomputes affected current-day rotation from surviving completions. Preserve unrelated completions. Hide completed work from active checklists without freeing its automatic slot.
- Moving between Daily Lists preserves applicable recurrence. Regular to Daily defaults to rotational and requires confirmation before removing dates. Daily to Regular requires confirmation before dropping recurrence. Cancellation changes nothing. Preserve compatible metadata and history. On refresh retain compatible placement, otherwise reallocate or postpone incompatible pending work.
- Confirm Task, List and Board deletion with descendant counts and history impact. Cascade permanent deletion through owned descendants, occurrences, completions and active references. Remove obsolete template references and repair rotation starting positions. Distinguish Undo from deleting a definition.

### Constructing a Daily Plan

1. Resolve the owner-local date using Asia/Kolkata initially. Prefer the date override, then weekday assignment. Use a blank day when neither exists. Allow creating, editing, renaming and deleting templates. Editing just today changes only its snapshot. Deleting a template clears future references and preserves saved days.
2. A List maps to zero or one stable category. Default newly mapped Lists into matching templates unless excluded. Allow mapping and selection from List or template settings. Apply configured eligible order independently of Board order. Unmapping ends automatic eligibility. Repeated compatible Blocks share rotation progress.
3. Separate dated ordinary work from automatic Block selection. Exclude completed, skipped, already assigned and explicitly postponed work from new selections. Deduplicate across the entire day. A blank day allows custom Blocks and manual selections outside ordinary compatibility rules. Suppress automatic ordinary and rotational selections there.
4. Place each pending Mandatory Daily Task once in the first compatible Block outside N. Create one Dailies Block only for unmatched mandatory work. This applies on blank days too.
5. Visit Blocks in order. Within remaining N, alternate eligible Daily Lists in configured order, continuing across compatible Blocks. Respect each List's allowance across the entire local day. Unused allowance expires at midnight. Rotational work can use every slot.
6. Within a Daily List select pending activities in queue order, skipping completions already credited to that cycle. With Abs, Chest, Shoulders and allowance two, completing only Chest leaves Abs and Shoulders next. Finish-cycle mode stops selection at the boundary. Wrap mode can tentatively select from the next cycle to fill the allowance. Never select the same activity twice in a day. Keep ahead-of-cycle completions credited to their own cycle. Commit cycle progress only through completions.
7. Fill remaining slots from Regular Lists in circular order, one top eligible Task per turn. Skip exhausted Lists and stop after a full pass without a selection. Continue the temporary position across Blocks. Never turn a completed Ordinary Task into recurring work.
8. Keep committed horizontal progress per category across dates and templates. With no automatic regular completions retain the starting position. Otherwise resume from the List of the earliest unfinished automatic regular assignment in original sequence. If all completed, continue after the last selection. Skip unavailable Lists in configured order. Manual extras, direct unallocated completions, finish order and display reordering cannot advance this position.

### Changes during the day

- N is the automatic workload target. Pending, completed and postponed automatic ordinary and rotational assignments consume their original slots. Manual extras may exceed N. Moving an automatic assignment preserves its original charge and sequence. Optional Block times never trigger movement, resizing or refill.
- Allow manual additions from Boards and the planner, including lower queue entries, without reordering the underlying List. Preserve compatible manual order and placement on refresh. Changing the day's template reorganizes pending work, preserves completion history and keeps compatible manual work. Postpone incompatible manual work. Carry forward spent automatic capacity across matching Blocks in category order when replacing a template.
- Postpone removes pending ordinary or rotational work from active Blocks through the local date. Show its source in Postponed until Tomorrow. At midnight restore precedence within the originating queue, retaining relative order. Leave unmapped work pending on Boards. Mandatory activities use Skip today and remain incomplete without creating a backlog.
- Completion and postponement never refill slots. Explicit Refresh retains valid assignments and fills unused capacity or slots freed by deletion or lost eligibility. Respect consumed allowances, manual changes and exclusions. Identical inputs yield identical assignments. A manual replacement remains available.

### Schedule and rollover

- Only ordinary Tasks accept a Deadline, a Scheduled Commitment or both. Validate complete start/end windows and end after start. Show commitments on their scheduled dates, deadlines on their due date and overdue deadlines until complete. Show unresolved past windows under Missed until completed, rescheduled or deleted. A missed window alone never creates an overdue deadline.
- Show one active entry per Task with both properties when relevant. Give the schedule precedence over a duplicate Block entry. Allow manual early selection and completion. Show overlaps independently. Order timed entries chronologically, then date-only entries by descending priority. Use due date and stable identity to resolve ties. Display time windows, Before plus time, or Due today as appropriate.
- Run ensure-today at local midnight using Supabase Cron and on launch, synchronization and active date change. Use the same idempotent operation. Expire uncompleted mandatory occurrences as missed while preserving explicit skips. Carry unfinished ordinary and rotational work forward under normal eligibility rules.
- After downtime preserve saved days. For missing dates record missed mandatory occurrences once for applicable definitions. Do not fabricate ordinary plans or rotate queues for those dates. Generate only today. Use stored local dates for history. Future navigation shows template assignments and dated commitments without allocating future ordinary work.

## Testing Decisions

There is no existing application test suite. Use two agreed boundaries. Assert observable outcomes and persisted behavior after reload. Avoid assertions about private helpers, database call order or component structure.

### Authenticated application API with a real test database

Use isolated migrated data, controlled server time and independent sessions. Exercise the same operations used by the browser. Keep clock control confined to tests.

| PRD coverage | Required evidence |
|---|---|
| A01–A03 | With four populated queues and N of three, get I1, P1, C1 then S1, I2, P2. Completing all starts next day at C2. Empty and unmapped Lists cannot cause duplicates or loops. |
| A04–A05, A14, A23 | Verify mandatory fallback, skip, blank days, shared allowances, partial cycles, both boundary modes, fresh checklists and direct Board completion. |
| A06–A09 | Complete, postpone, manually add, move, refresh twice and switch templates. Assert saved positions, exclusions and consumed capacity after reload. With three assigned and one postponed, two remain active even with available backlog. |
| A10–A11, A24 | Verify dual dates, overlaps, due-time ordering, early completion, overdue and missed states with no duplicate active entry. |
| A12–A13, A18, A25 | Reject incomplete parents, verify both conversion directions and cancellation, delete descendants and verify historical consequences. |
| A19, A26 | Race two launches with rollover, repeat refresh and completion requests, recover a two-day gap and verify one current plan and no false advances. |
| Ownership and failures | Reject unauthenticated and foreign-owner access. Verify no partial writes after failure, safe retry after lost responses and conflict handling on stale edits. |

For A1, B1, C1 initially assigned with N of three, test each row after completion and after immediate Undo leading to the same state.

| Effective completions | Next day |
|---|---|
| None | A1, B1, C1 |
| A1 | B1, C1, A2 |
| A1 and C1 | B1, C2, A2 |
| A1 and B1 | C1, A2, B2 |
| All | A2, B2, C2 |

### Browser workflows

- On desktop and mobile, sign in, capture Tasks, configure a template, generate today, edit a card, complete subtasks, complete and undo, postpone and refresh. Reload and verify both views agree.
- Exercise keyboard and touch alternatives for movement, cancellation of destructive actions, overlapping commitments, blank days and small-screen navigation. Verify failed saves remain visible and recoverable. Confirm a second session sees saved changes on sync without reshuffling the plan.

### Release gate

Pass type checks, lint, automated API and browser tests and production build. Apply migrations to a clean environment. Document owner provisioning, configuration, migrations, deployment, rollover recovery and troubleshooting. Deploy the static SPA to Cloudflare Pages with Supabase within personal free-tier constraints. Verify direct route reloads, authorized access, persistence and the core workflow on laptop and phone. Record actual checks and remaining limitations before declaring Release 1 usable.

## Out of Scope

- Completed Tasks browsing, search, historical restoration and history editing. Immediate Undo remains included.
- Habit configuration, heatmaps, streak calculations and reminders, Calendar, Needs Attention, Upcoming This Week, reminder configuration and backup/export tooling. Preserve underlying allocation and completion facts only.
- Android packaging, native alerts, widgets, offline write queues, collaboration, third-party calendar sync, advanced recurrence, duration fitting and automatic replenishment.
- PRD scenarios A15–A17 and A20–A22 belong to later releases. A14 and A18 cover stored facts and cascades here. Their habit displays and reminder behavior wait for the relevant release.

## Further Notes

Use the agreed PRD clarifications in §§14.1–14.2, the shared glossary and ADRs 0001–0003 when interpreting this release. Reversible defaults include reusable owner-wide labels, append-on-create, explicit parent completion, wrap mode for new Daily Lists, blank fallback days and deterministic schedule tie-breaks. The capacity mapping on template replacement is a proposed implementation convention. Verify it against real use. Keep changes to these defaults local to their respective behavior.
