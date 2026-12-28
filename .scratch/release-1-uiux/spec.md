# Release 1 — Pre-deployment UI/UX refinement

Status: ready-for-agent

## Problem statement

Release 1 core functionality has been accepted through ticket 11, but its current interface exposes implementation-oriented controls and is difficult to use comfortably on laptop and phone. Deliver the approved compact, original do-it visual system and interaction design before production deployment, without rebuilding or widening the accepted planning domain.

## Authority and baseline

- [UI/UX specification](../../docs/UI-UX.md) is the design authority (especially §§3–9, 12–14).
- [Standalone prototype](../../docs/prototype.html) is the visual and interaction reference, not production code, a database model or a source of scheduler semantics. Its mock data, unsupported navigation, algorithms and features from later releases must not enter the production application.
- [Release 1 spec](../release-1/spec.md), [acceptance](../release-1/acceptance.md), [original UX feedback](../release-1/to-be-fixed.md), [GLOSSARY](../../GLOSSARY.md) and ADRs [0001](../../docs/adr/0001-share-authoritative-planning-and-completion.md), [0002](../../docs/adr/0002-preserve-daily-allocations-and-completion-history.md), [0003](../../docs/adr/0003-preserve-rotation-progress-across-templates.md) govern persisted behaviour. Existing ticket 11 records 86 local passing tests and owner-reported seven targeted live checks; establish a fresh baseline before edits and revalidate, do not claim the earlier results as new.
- Precedence: preserve accepted domain/security/data contracts when an illustration conflicts with them; apply approved compatible presentation and workflows. Record contradictions and ask the owner before new domain semantics, migrations, unapproved APIs or later-release scope. Do not copy a proprietary application's precise interface.
- Use existing React/TypeScript/Vite, React Router, TanStack Query, Tailwind/CSS and Supabase. Do not replace the working app, add a second application, introduce front-end planner logic, mock production data or change deployment infrastructure.

## User stories

1. I can launch into actual saved today, use the sidebar/board shortcuts on desktop and bottom navigation/drawer on mobile, and set appearance and layout preferences.
2. I can capture tasks rapidly at either end of independently scrollable, resizable board lists, see their list type and mapping, and organise work without repeated management buttons.
3. I can open shared compact task details from any existing view, edit with reliable autosave, complete the intended task/occurrence, and undo a mistake.
4. I can read and execute today's saved plan vertically or in optional desktop columns, see progress and source lists, place or move tasks through meaningful selectors, and postpone/skip without corrupting rotation.
5. I can manage reusable templates through a selector and edit the chosen day explicitly, with accessible controls, numeric N, optional times and clear consequences.
6. I can inspect actual commitments, overdue/Missed items and postponed tasks in an independent desktop panel or mobile drawer without obscuring today's checklist.
7. I can perform the existing core flows on laptop and phone; failures, conflicts, confirmations, accessibility and data recovery remain reliable.

## Scope and constraints

Production R1 routes: Daily Tasks, Boards, and supported appearance/settings flows; shared task editor, template management, day-specific planner, schedule and postponed overview. Render only live, relevant controls. Habit Streaks, habits/configuration/indicator, Calendar, Completed Tasks history, Needs Attention, Upcoming This Week, reminders, reset/regenerate adjustments, command palette, new history lifecycle and production board colour fields are not part of this milestone. Historical plan inspection is still supported; a separate historical completion browser is not. Do not introduce new persistent preference schema: use versioned, validated owner/device-scoped browser-local preference storage (never credentials or task data); do not imply cross-device preference sync.

Core guarantees: one saved plan per owner-local date, stable assignment/task/occurrence identities, server planning and authenticated ownership, atomic validated writes and idempotent requests, revision conflicts, recoverable failures, exact completion Undo, independent deadline and scheduled interval (both can coexist), mandatory outside N vs rotational inside N within allowance/cycle, horizontal/vertical rotation and original automatic sequence/charge, manual extras may exceed N but respect other eligibility, no refill on completion/postpone, explicit Refresh reconciles under existing rules, preserved completed and compatible manual work on template changes, incompatible manual work follows existing disposition with an explanation, no future ordinary allocation/retroactive generation, rollover and downtime recovery unchanged, deletion impact and current R1 cascade preserved.

## Design compatibility and decision register

Apply UI/UX §13 D01–D18 as follows. These are release-scoped implementation guardrails, not permission to silently amend the design. Owner clarification is requested for duplication, lowering N and generated-day manual-only temporary blocks. Until explicitly resolved, the safe baseline is to omit duplication, preserve current N reconciliation and expose only existing supported day-specific/blank-day editing. Tickets may proceed with compatible work; do not treat an unanswered question as approval. Before resolving 04, record the owner's decision or explicit acceptance of the limitation. Where a feature is deferred or conditional, record the gap in the milestone acceptance and do not expose a dummy action.

| ID | Disposition |
| --- | --- |
| D01–D02 | Implement both capture locations, independently scrollable lists, right panel and mobile overview drawer. |
| D03–D05 | Real mandatory/rotational semantics, dual dates, future template/dated work only; no provisional ordinary assignments. |
| D06 | Keep verified N/charge and explicit reconciliation rules unless owner approves a separate policy for removing already-valid incomplete automatic selections. Show N as target, not cap; explain existing work may remain above new N. |
| D07 | Keep current template replacement rules, expressly explain incompatible manual work may be postponed and completed facts are preserved. A destination-review extension requires owner decision. |
| D08 | Reuse current dated block edits and blank-day manual placement; a guaranteed empty manual-only block in a generated day is not assumed merely from N=0 (mandatory selection may still happen). Do not promise manual-only without a verified implementation and approved policy. Confirm removal impacts and do not delete source tasks. |
| D09 | Existing planner move SQL sets disposition active and block_id without recreating assignment; verify current final wrapped API and test restore to an explicit compatible block only for an eligible pending postponed ordinary/rotational assignment on today. Preserve original charge/sequence/occurrence; never clear a mandatory skip, duplicate assignment or bypass schedule precedence. No compatible block: explain and keep postponed. If existing operation cannot meet invariants, stop and raise decision. |
| D10 | Task duplication is an approved UX intent but no dedicated operation identified. Pending owner decision on narrow atomic duplication; no staged capture-then-edit masquerading as success, no dates/history/plan copying without permission. List duplication not approved. |
| D11–D13 | Keep deletion cascade and existing Refresh; historical retention/edit/reopen and reset-adjustment policy, later feature routes excluded. |
| D14 | Use honest plan progress from real assignment records: for each Block count distinct active pending and effective completed assignments with that saved block identity, excluding skipped/postponed/missed and schedule-precedence duplicates. Count completed only from effective completion data; N separately. Overall label as Block/plan progress, deduplicated across blocks by work identity; show pending Schedule separately. Include completed dated work in a combined day denominator only if real API exposes stable completion facts; do not imply broader progress or invent historical facts. Distinguish zero eligible work from 100%. Document exact interpretation and test. |
| D15–D17 | Later habit/neglect/calendar/history features and source colour model; local presentation preferences only. |
| D18 | Visually verify actual application at agreed widths and both themes; prototype itself is not browser verification. |

## Work breakdown

See [map](map.md). Tickets are ordered so shared components precede dependent views, followed by an integrated regression gate. Ticket 01 is externally blocked by Release 1 ticket 11 (resolved). Release 1 ticket 12 is externally blocked by this effort's ticket 04 (resolved only after evidence). No production deployment in this milestone.

## Acceptance

- Every applicable item in UI/UX §14 and the four tickets has observable evidence. Verify current desktop/mobile routes, actual state and failure paths; no placeholder actions.
- Maintain earlier Release 1 test matrix, including server/database APIs, ownership, idempotency, stale revision, save-completion ordering, recurrence, rollover and schedule precedence. Additional browser tests protect new interactions. Do not modify tests simply to conceal regressions; update selectors and deliberate changed interaction expectations while keeping behavioural assertions.
- Record fresh typecheck, lint, test, build, visual screenshots/review, configured live/device checks or explicit blockers in milestone acceptance. Do not claim unavailable verification. Existing release deployment/live-provisioning checks remain ticket 12.
