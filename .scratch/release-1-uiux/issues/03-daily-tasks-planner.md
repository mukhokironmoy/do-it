# 03: Daily Tasks, templates, planner and overview

**Type:** implementation

**Blocked by:** 02

**Status:** resolved

## What to build

Use [spec](../spec.md), [UI/UX §§7–9, 12–14](../../../docs/UI-UX.md), [prototype](../../../docs/prototype.html) and original feedback. Relevant files: `src/DailyTasks.tsx`, `src/PlannerSettings.tsx`, `src/planner.ts`, `src/Schedule.tsx`, shared components from 01/02. Read existing planner migrations and edge function before altering integrations. Do not port prototype scheduler or change automatic selection rules, accounting, retries or owner-local dates.

- Header: date navigation (previous/next, picker, Today), active template selector, distinct Plan and explicit Refresh controls, Add Task and responsive overview trigger. Show actual compact plan progress/count using decision register, not inferred completed commitments or double-counted work. Default vertical blocks, optional desktop columns persisted; mobile always vertical. Keep independent scroll and useful empty/all caught up/error states.
- Block: ordered mixed ordinary/mandatory/rotational rows, real source List name, optional informational times, completed count, N displayed as automatic target, collapsible completed rows and Add Task. Handle unmatched mandatory Dailies fallback. Manual additions/moves may exceed N but do not bypass list eligibility or schedule precedence. Preserve original sequence, charge, occurrence, queue order. Historical plan views show actual saved states and no planning mutations; future views show template/date overrides and dated commitments only, no ordinary provisional allocation.
- List-first Add Existing Task dialog (eligible source List + Board for disambiguation, then eligible task, confirmation, empty states); use shared Create New Task only with explicit source then verified placement. Task reordering within block and between blocks by pointer/touch where reliable and accessible up/down/menu destination alternative (existing move/before operations); open source List. Postpone next compatible block or chosen compatible block is movement, tomorrow is remove; mandatory uses Skip today; no extra date or reset operation.
- Template selector opens create/manage/edit modal (full-screen mobile); reusable template name, stable category, ordered blocks, numeric nonnegative integer N, optional start/end, eligible List order/include/exclude, weekday defaults and date overrides, blank fallback. Explicit Save/Cancel and existing template management/deletion semantics. Preserve separate template vs dated snapshot; no edits to past days.
- Dated planner dialog with explicit Apply Changes/Cancel, existing today block edits, categories, N, optional times, order and eligible lists. Apply current decision register for N and temporary blocks. Confirm block removal (source tasks not deleted) and template replacement impact (completed work preserved, compatible manual work retained, incompatible manual may be postponed); keep existing backend reconciliation and spent capacity. Do not fake general manual-only block, automatic removal policy, future generated previews or reset.
- Right overview desktop visible by default, independent collapse/resize (260–480px, default 320) and scroll. Persist width/collapse/section expansion; Schedule expanded by default. Mobile opens separate right drawer (Schedule + Postponed, not above/below blocks), reachable from header, mutually exclusive with nav drawer, retains main scroll. Show real pending counts only.
- Schedule: preserve actual time window, deadline/time, dual-date deduplication, chronology/priority, overdue and Missed, overlap handling, early completion and existing recovery paths. Use shared task editor, display sources, no new fitting/rescheduling logic. Postponed: clickable real rows with source and actual task details, not text-only; verify and expose restore to explicit compatible block today only under D09, using move and the same request/assignment IDs. Preserve charge, sequence, no duplication, no reactivation of skipped or completed, and leave incompatible work postponed. Implement API regression test first; if not possible without domain changes, record blocker and request owner approval.
- Keep all real planner error/pending/revision/retry and synchronization semantics. Do not make navigation/ordinary edits trigger regeneration. No Habits, Calendar, Completed Tasks browser, Needs Attention, Upcoming, reminders or placeholder counts.

## Acceptance

- [x] Daily Tasks opens to actual today, reload without reallocation; vertical/columns preserve order and state, collapse and preference restore. Progress uses real assignments and tested excluded/dedup cases, mandatory outside N and rotational inside N, manual additions beyond N.
- [x] Add existing work through List-first picker; move/reorder using pointer/touch and menu/keyboard; postponement to next/specific compatible block and tomorrow respectively, distinct Skip today. Verify unchanged planner/queue/charge identity after reload and refresh twice.
- [x] Restore eligible postponed ordinary and rotational assignments via same persisted identity, preserving charge and sequence, with no duplicate/refill; reject incompatible destination, completed/skipped, non-today and conflicting/retried requests. If owner declines or API cannot support, document and do not expose.
- [x] Template create/edit/delete, weekday defaults, date override, blank plan, N numeric, contributing List order/exclusions, cancel no mutation and explicit dated apply work; switching templates preserves completed/manual facts as existing semantics. Test N change and removal under approved scope and confirm no source deletion.
- [x] Past saved days read-only for planning and show real dispositions. Future template/dated work without future ordinary allocation or cursor change; future dated early completion still supported as existing contract.
- [x] Desktop overview independently scrolls/resizes/collapses; mobile drawer and main plan easy to access; schedule/missed/overdue/overlaps and dual-date dedup remain correct, postponed task opens real editor.
- [x] Run typecheck, lint and relevant planner, rotation, refresh, daily, schedule, rollover and browser suites; retain all tested reliability/owner-local date semantics. Record results and decision-register gaps.

## Comments

- 2026-12-29: Owner explicitly authorized ticket 03 only, overriding the earlier stop-after-02 instruction. Claimed before changes; clean fixed point `138ff43bcaec59f8b06a9597d63455a9bcc60af3` on `main`. Read implement/TDD/code-review skills, required spec/map/UI-UX/prototype, tracker/triage/domain instructions, glossary, ADRs, planner migrations and edge wrapper. Owner confirmed existing Playwright browser and API/RPC test seams.
- 2026-12-29: Fresh baseline typecheck/lint passed. Full baseline: 109 passed, 2 live-only skipped, 1 mobile browser timeout at `browser.spec.ts:520` waiting for Saved near the 30-second overall limit. Focused unchanged browser rerun with one worker: both 390px and 1280px passed. No tests or timeouts changed to conceal this result.
- 2026-12-29: D09 API test written and executed before application changes. Ordinary restoration passed; skipped mandatory rejection failed with “Received promise resolved instead of rejected”. Returned assignment disposition changed from `skipped` to `active` while `task.skipped` stayed true. Per the ticket's explicit API gate and milestone D09, stopped application implementation and set needs-info. No production code, migrations, subsequent tickets or deployment changed.

- 2026-12-29: Owner approved the narrow backend guard in a new migration and resuming all ticket 03 work. Existing browser/API seams remain confirmed. Review fixed point for resumed work: `84ed85d`. No unrelated scheduler work, ticket 04 or deployment authorized.
- 2026-12-29: Completed ticket 03 implementation and all local acceptance. Final full suite: 128 passed, 2 live-only skips; typecheck/lint/build passed. Standards finding fixed and re-reviewed; Spec has no findings. Resolved 03; no 04 work or deployment started.

## Answer

Resolved after the approved new migration, ticket 03 UI implementation, final regression and two-axis code review. The initial diagnostic gate is preserved below as history; current acceptance evidence is recorded at the end.

### Initial diagnostic outcome (before owner approval)

**Blocked; not implemented or resolved.** All acceptance checkboxes remain open. The first API-first D09 gate found an existing backend invariant gap. No new restore control is exposed, and the rest of ticket 03 has not been implemented. This is diagnostic work, not acceptance of the requested UI.

### Reproduction and approval required

`tests/planner-restore.spec.ts` uses the final public planner API through the same `runPlanner` wrapper used by production and all migrations, not direct private-table writes:

1. Configure a Daily List and mandatory Task, ensure today, then Skip today.
2. Confirm the saved assignment is `skipped`, occurrence `skipped: true`, completion null.
3. Call existing `move` into a compatible current Block with a fresh revision/request.
4. Expected: rejection and no reactivation. Actual: success, assignment becomes `active`, occurrence remains skipped.

`20261227000800_schedule.sql`'s move branch unconditionally sets `disposition='active'`; `20261227001000_rollover.sql` wraps but does not guard it. This violates ticket 03's acceptance requirement to reject skipped work. The regression was run unmarked and failed first. Its final `test.fail` marker is explicit, local to the rejection assertion after successful setup, and points to this unresolved approval gate. It is not a passing acceptance check. Remove the marker when an authorized fix lands; an unexpected pass will fail the suite.

Owner approval requested: permit a narrow backend validation change/migration to reject movement of a skipped mandatory occurrence, with regression verification of atomic rejection, retries and unchanged assignment/occurrence facts, then resume ticket 03. Alternatively explicitly accept deferring restore under D09. No guard or migration has been applied without approval. Existing N policy (D06), generated-day manual-only blocks (D08), and duplication (D10) remain under the milestone safe baseline.

### Diagnostic changes and validation

- Added API checks for ordinary and rotational postponed restoration: same assignment/occurrence, source, original sequence, charge and capacity; identical request replay; conflicting request reuse rejection; incompatible/future/completed rejection; two explicit refreshes without duplication/refill.
- Added the executable skipped-mandatory rejection contract with the documented expected-failure marker.
- Typecheck, lint and build passed after the diagnostic tests. Build retains existing bundle-size and dependency directive warnings.
- Full final suite and post-commit Standards/Spec review results will be appended below. Hosted tests require credentials; no live, physical-device or new visual UI acceptance is claimed.

### Post-commit review

Reviewed diagnostic commit `1020b79` against the pinned fixed point in independent fresh Standards and Spec agents, as required by the implement skill.

#### Standards

No findings. Tests use the established public RPC seam/fixture. The expected-failure marker follows successful setup assertions; ticket/map accurately retain needs-info and incomplete acceptance. No actionable baseline smells.

#### Spec

One limited diagnostic finding: a random nonexistent destination did not prove rejection of an existing Block incompatible with the source List. Added a real third Block excluding the source List, asserted `Incompatible Block`, then read back the same assignment still postponed with no destination. Added explicit ordinary/rotational and automatic-origin setup assertions. The reviewer confirmed the D09 stop is required and the wider UI remains honestly unimplemented. Final re-review and validation follow below.

### Final validation and review outcome

- `npm.cmd run typecheck`: passed, including review fix.
- `npm.cmd run lint`: passed, including review fix.
- `npm.cmd run build`: passed (unchanged production code; existing bundle-size/dependency-directive warnings).
- `npm.cmd test -- --workers=3`: **115 discovered, 112 ordinary passing checks, 1 documented expected failure, 2 credential-dependent live skips**, no unexpected failures, approximately 3.4 minutes. Playwright reports “113 passed, 2 skipped” because expected failures count toward its passed total. Covers planner, rotation, Refresh, Daily Lists, Schedule, rollover and browser suites. This run began at `1020b79`; no application changes followed.
- Final review-fix verification at `dfbd223`: `npx.cmd playwright test tests/planner-restore.spec.ts --workers=1`: **2 passing restore scenarios, 1 documented expected failure**, no unexpected failures (Playwright summary “3 passed”). The real excluded-List destination is covered in both ordinary and rotational scenarios. No acceptance of skipped reactivation is implied.
- `git diff --check`: passed.
- Final independent Standards re-review through `dfbd223`: no findings. Final Spec re-review: prior incompatibility-coverage finding closed, no remaining diagnostic findings. Review totals: **Standards 0; Spec 1 fixed, 0 open**. Both confirm that the ticket remains blocked/incomplete, not accepted.

Diagnostic commits: `1020b79` and `dfbd223`; final tracker evidence committed separately. Awaiting explicit owner approval for the narrowly described backend guard or a restore-deferral decision. All UI acceptance work remains outstanding. No application changes, migration, subsequent ticket or deployment performed.

### Resumed implementation

Owner approved the narrow guard and completion of ticket 03 on 2026-12-29. Added **new** migration `20261229001100_guard_skipped_placement.sql`; previous migrations are unchanged. The trigger rejects active placement of a skipped mandatory occurrence inside the existing transaction, leaving revision checks, receipt replay, rollback, occurrence state and capacity accounting under the existing planner. The expected-failure marker was removed; the same test was run red before the migration and green afterwards, including repeated rejection/readback equality and replay of a successful earlier move after a later skip.

Daily Tasks now has owner-local date navigation/Today, template create/manage entry points, distinct Plan/Refresh, synchronization, honest Block progress, vertical/default and desktop Columns, persistent Block/completed expansion, source links and list-first placement with explicit-source shared capture before verified placement. Pointer handles and up/down/destination controls preserve the existing assignment operations. Postpone offers next/specific compatible Block movement and tomorrow removal; mandatory work uses Skip today. Past saved planning remains read-only; future views render actual template structure/dated commitments without ordinary allocation.

Plan uses a dated Apply Changes/Cancel dialog; templates use Save/Cancel in mobile-fullscreen/desktop dialogs. Editors retain category identity, numeric N, optional times, List order/exclusions and weekday/date assignment semantics. Removal and template replacement explain consequences and preserve source Tasks, completed facts and spent capacity through existing reconciliation. Dated N=0 Blocks are identified as date-only, without promising general manual-only behavior.

Desktop overview is visible by default, resizable/clamped 260–480px, collapsible and independently scrollable. Compact/mobile uses a separate right drawer sharing the shell's overlay ownership, retaining main scroll and exposing real Schedule/Postponed counts. Schedule retains existing sorting/overlap/Missed/overdue/dual-date semantics and shared details. Eligible ordinary/rotational postponed work restores to an explicit compatible Block today with the original assignment; incompatible work stays postponed. Failed/lost responses retain destination and immutable request for retry.

New acceptance tests cover UI flows, effective progress with mandatory/rotational/manual extras and exclusions, schedule precedence, restored identity and replay, N/removal/source capture, pointer cancellation, saved preference geometry, dense independent scrolling, nested editor Escape and real application screenshots. Existing tests were adapted for dialogs/menus and mobile overview placement while retaining their domain assertions. The source-List link focuses the actual List on Boards. Menu dismissal now ignores queued scroll events when its anchor has not moved.

Final full-suite, visual evidence and independent review results are recorded below. D06 lowering-N policy, D08 general manual-only Blocks and D10 duplication retain the milestone safe baseline; no new scheduler policies or later features are introduced. Ticket 04 and deployment are untouched.

### Implementation review and fixes

Implementation commit `e183102` was reviewed against resumed fixed point `84ed85d` in independent fresh agents.

#### Standards

One P2 finding: successful planner saves closed dialogs without a persistent accessible success announcement (UI/UX §12.3, “Announce save and error state”). Added a polite, atomic live status for pending/confirmed planner saves; it remains in the main workspace after dialog closure, with a corresponding persistent region in the mobile overview so Restore acknowledgement survives its nested dialog. The new assertion failed before implementation; final verification follows. No baseline smell findings.

#### Spec

No actionable findings. The persistent ApplicationShell header supplies shared Add Task, while the Daily header supplies date/Plan/Refresh/Overview controls. Guard/replay/identity and original operations are preserved; D06/D08/D10 remain within the safe baseline. Final tests and tracker completion were still pending at review time.

Additional visual check: long-title hit areas overlapped the drag handle. The geometry assertion failed first; the handle now occupies the source row with reserved space. Vertical full-width correction likewise had a failing geometry assertion before its fix. The first broad run found two active-row selectors counting the newly retained completed section; those selectors now target active rows, additionally assert Completed visibility, and keep all no-refill/identity checks.

Pre-review-fix full run at `e183102`: typecheck/lint/build passed, **128 tests passed, 2 credential-dependent skips**, no expected failures (130 discovered). Final post-fix suite and reviewer confirmations follow below.

### Final acceptance evidence

| Acceptance | Verification |
| --- | --- |
| Actual today, saved allocations and progress | `planner-reliability.spec.ts`, `release-acceptance.spec.ts`, `daily-ui-browser.spec.ts`: independent launch/focus/reconnect/reload preserve the saved plan; Block progress includes effective completion and manual extras, excludes skips/postponement and dual-date Schedule precedence; mandatory outside N and rotational inside N. No fictional completed Schedule denominator. |
| Placement, reorder and postponement | `daily-ui-browser.spec.ts`, `refresh.spec.ts`, `daily-browser.spec.ts`: List-first confirmation, explicit-source capture/placement, pointer reorder/cross-Block drop/Escape cancellation, up/down and touch/keyboard menus, next/specific Block movement versus tomorrow, distinct Skip today, source List navigation/focus; original queue/charge/sequence survive reload and two refreshes. |
| Restore and backend guard | `planner-restore.spec.ts`, `daily-overview-browser.spec.ts`, planner reliability suites: ordinary/rotational restore preserves assignment/occurrence/charge/sequence and rejects existing excluded-List destination, invalid/future/completed work, conflicting request reuse and stale revisions. Skipped mandatory moves now reject without any saved-state/revision change on repeated attempts. Earlier successful receipt replay after a later skip does not reactivate. Mobile lost-response restore retries identical payload/UUID without refill/duplication. |
| Templates and dated planning | `planner-browser.spec.ts`, `template-ui-browser.spec.ts`, `planner.spec.ts`, `refresh.spec.ts`, dated UI check: CRUD, defaults/override/blank, categories, List order/exclusions, invalid negative/fractional N rejection, zero target, Save/Cancel versus dated Apply/Cancel, unchanged reusable snapshot on dated edits, template replacement preservation, confirmed/cancelled Block removal and no source deletion. Lower N preserves current original-charge reconciliation as required by D06. |
| History and future | `rollover-browser.spec.ts`, `rollover.spec.ts`, `schedule.spec.ts`, new date-navigation UI checks: actual saved past assignments/dispositions and disabled planning/completion, missing past plans remain missing, future structure/dated work only without ordinary allocation/cursor changes, existing early dated completion and rollover/downtime contract retained. |
| Overview, Schedule and responsive UI | `daily-overview-browser.spec.ts`, `daily-ui-browser.spec.ts`, `schedule-browser.spec.ts`, `schedule.spec.ts`: independent dense main/overview scrolling, retained main scroll, right drawer and single overlay focus, source/shared editor, collapse/section/layout persistence, resize clamps and keyboard/pointer operation, real pending counts, overlaps/Missed/overdue and dual-date dedup. Nested editor Escape preserves the mobile overview. |
| Regression, accessibility and visuals | Full suite includes every existing API/browser suite; focused checks prove persistent polite save announcement survives Apply and nested Restore closure, and title/drag hit areas do not overlap. [Evidence index](../evidence/ticket-03/README.md) contains 38 real application captures at 390/820/1280/1440px, Light/Dark, Plan/Templates/Overview and populated/editor states. |

### Final verification and review

- `npm.cmd run typecheck`: passed on final application code and final test changes.
- `npm.cmd run lint`: passed.
- `npm.cmd run build`: passed; existing bundle-size/dependency directive warnings retained. [Build log](../evidence/ticket-03/build.log).
- `npm.cmd test -- --workers=3`: **128 passed, 2 skipped, 130 discovered**, approximately 3.8 minutes, on final application commit `80acfd4`. **No expected failures remain.** [Full suite log](../evidence/ticket-03/full-suite.log).
- Review-fix checks passed: saved announcement after modal close, lost-response restore, dense scroll/width/hit-area geometry at 390/1280, pointer reorder/cancel. Final desktop pointer-resize and LIVE isolation checks are recorded in the evidence index.
- `git diff --check`: passed.
- Final Standards re-review through `80acfd4`: prior P2 save-announcement finding closed, **0 open violations or actionable smells**. Final Spec re-review: **0 findings**. Both also reviewed the final LIVE-isolation and pointer-resize test follow-up without findings. Totals: **Standards 1 fixed (P2), 0 open; Spec 0**.

The narrow migration and UI implementation are committed (`e183102`, `80acfd4`), followed by the final evidence/tracker commit. Existing migrations and selector algorithms were not modified. D06 lowering-N policy, D08 general manual-only Blocks and D10 duplication retain the approved safe baseline. No remaining ticket 03 blocker. Hosted credentials/independent contention and physical-device verification are not claimed and remain external integrated/release gates. **Stopped after 03; ticket 04 and production deployment were not started.**
