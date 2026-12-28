# Release 1 acceptance evidence

Initial run: 2026-12-27. Final sign-off: 2026-12-28. Ticket: [11](issues/11-release-acceptance.md).
Baseline: `c69e094511768810629548da60f742f9860c3c21`.

**Verdict: ticket 11 functional acceptance passed.** Local checks and owner-run
live checks establish the behavior below, including independent-session completion
and planner contention through Supabase Auth/PostgREST/Edge. At the initial run
no live environment was available; the chronological follow-up records provisioning,
defect fixes and passing live reruns. Production readiness is not declared: hosted
Cron, deployment and physical-device checks remain ticket 12 work. The owner wants
a separate UI/UX improvement ticket before deployment.

## Commands and outcomes

Run from the repository root on Windows with Node 24.13.0 and bundled Chromium.
Use `npm.cmd`/`npx.cmd` because PowerShell blocks the `npm.ps1` wrapper.

| Command | Outcome |
| --- | --- |
| `npm.cmd run typecheck` | Passed before and after adding acceptance coverage. |
| `npm.cmd run lint` | Passed. |
| `npm.cmd run build` | Passed; Vite emitted dependency `use client` directive and chunk-size warnings. |
| `npx.cmd playwright test tests/release-acceptance.spec.ts --workers=1` | 3 passed: two dated recurring completions; two isolated browser sessions at 390px touch and 1280px keyboard. |
| `npm.cmd test -- --workers=2` | Latest full run: 86 passed, 2 live-only tests skipped, 0 failed (2.6 minutes). Includes all API and browser suites; earlier results are retained chronologically below. |
| Clean database migration | Each `database()` fixture creates an empty PGlite PostgreSQL database, installs Auth role/function scaffolding, then applies all ten SQL migrations in filename order. Tests execute application RPCs under anonymous, owner and foreign roles. Passed in the focused and full runs. |
| Live Supabase suite | Initial run skipped both live tests. Latest owner-reported Phase 7 rerun: all 4 targeted live API/browser tests passed (1.1 minutes), including both browser sizes after the fixes below. |
| `npx.cmd playwright test tests/planner-reliability.spec.ts --workers=1` | Local 3 passed; Phase 11 owner-run live execution: 3 passed (22.3 seconds). |

The browser adapter emulates Auth and HTTP, forwarding application operations to
the migrated database. It does not emulate application SQL. PGlite serializes
transactions: concurrent calls and injected stale-snapshot interleavings verify
observable retry/conflict behavior, but cannot prove real connection lock races.

## PRD acceptance matrix

Paths below are under `tests/`. All listed evidence is local automated evidence.
The parent specification's Release 1 limits apply to A14 and A18.

| PRD | Evidence and observed behavior |
| --- | --- |
| A01 | `rotation.spec.ts`: mapped ordinary work appears in configured Block/List order. |
| A02 | `rotation.spec.ts`: two N=3 Blocks allocate I1, P1, C1 / S1, I2, P2; after all six complete, another template sharing the category starts C2, S2. |
| A03 | `rotation.spec.ts`: empty, unmapped, excluded and exhausted Lists terminate selection without duplication. |
| A04 | `daily.spec.ts`: mandatory work is outside N, Daily Lists alternate and share allowances across Blocks; partial cycles and both boundary modes retain completion credit. |
| A05 | `daily.spec.ts`: unmatched mandatory work uses one Dailies Block, including blank days; repeated Refresh cannot duplicate it. |
| A06 | `completion.spec.ts`, `rotation.spec.ts`, `browser.spec.ts`: completion hides active work, produces one effective record, commits rotation and never refills the saved day. Exact Undo restores progress. |
| A07 | `refresh.spec.ts`: postponing one of three assignments leaves two active after two Refresh calls despite available backlog; tomorrow restores source precedence. Keyboard/touch tests verify reload. |
| A08 | `refresh.spec.ts`, `planner-browser.spec.ts`: manual extras exceed N, movement preserves original charge and sequence, display order persists across Refresh and reload without changing source queues. |
| A09 | `refresh.spec.ts`, `planner.spec.ts`, `planner-browser.spec.ts`: template changes preserve history/spent capacity and compatible manual placements, postponing incompatible work. Day-only edits and saved snapshots survive reusable-template edits/deletion. |
| A10 | `schedule.spec.ts`, `schedule-browser.spec.ts`: Deadline and dual-date Tasks appear once in Schedule for Today; schedule takes precedence over Block placement. Due-time/date-only ordering, early completion and overdue states are covered. |
| A11 | `schedule.spec.ts`, `schedule-browser.spec.ts`: overlapping windows remain separate, ordered entries; no collision fitting. |
| A12 | `completion.spec.ts`, `browser.spec.ts`, `schedule-browser.spec.ts`: incomplete parents are rejected at the API and open details in the browser; checking the last subtask requires explicit parent completion. |
| A13 | `daily.spec.ts`, `data-management-browser.spec.ts`: Daily-to-Regular conversion requires confirmation; cancellation preserves recurrence and metadata. |
| A14 | `release-acceptance.spec.ts`: complete one mandatory definition on Dec 21 and 22, read both saved dates and assert distinct occurrences/completions with correct local dates, then obtain the same reusable definition with a fresh incomplete occurrence on Dec 23. `daily.spec.ts` also verifies fresh checklists and direct Board completion. Habit/streak UI is deferred. |
| A18 | `data-management.spec.ts`, `data-management-browser.spec.ts`: confirmed Task/List/Board deletion cascades owned descendants, occurrences, assignments, completion history and template references; unrelated history survives. Includes origin history after moves, stale impact rejection, cancellation and rollback. Reminder/habit displays are deferred. |
| A19 | `rollover.spec.ts`: controlled midnight launches interleave trusted scheduling, saved plans remain unique, retries preserve skips, and public scheduling is rejected. Phase 11 adds live independent-session contention on the current-date ensure-today operation; actual hosted Cron is ticket 12. |
| A23 | `daily.spec.ts`, `rollover.spec.ts`, `daily-browser.spec.ts`: Skip today stays incomplete/skipped through Refresh; tomorrow has a fresh occurrence without backlog. |
| A24 | `schedule.spec.ts`, `schedule-browser.spec.ts`: unresolved past windows appear once under Missed with original times; a missed window alone has no overdue flag. |
| A25 | `data-management.spec.ts`, `data-management-browser.spec.ts`: cancel preserves both dates; confirmation explicitly removes incompatible dates and defaults to rotational recurrence. |
| A26 | `rollover.spec.ts`, `rollover-browser.spec.ts`: recover a two-day gap once, record missed mandatory dates, preserve saved dates, generate only today and do not advance rotation for absent ordinary plans. |

## Five rotation examples

`rotation.spec.ts` exercises every row both directly and by completing in reverse
order and immediately undoing the completions outside the effective set. Each
test reads the next saved date through the application API.

| Effective completions | Next date's literal expected allocation |
| --- | --- |
| None | A1, B1, C1 |
| A1 | B1, C1, A2 |
| A1, C1 | B1, C2, A2 |
| A1, B1 | C1, A2, B2 |
| All | A2, B2, C2 |

## Reliability and workflow evidence

| Requirement | Evidence |
| --- | --- |
| Owner isolation | `api.spec.ts`, `completion.spec.ts`, `planner.spec.ts`, `schedule.spec.ts`, `data-management.spec.ts` reject anonymous/foreign access and invalid nested references. `rotation.spec.ts` rejects client access to server-only commit operations. Phase 7 verifies real Auth, closed registration, anonymous denial and owner access; foreign-role coverage remains in the isolated database suite. |
| Conflicting edits | `completion.spec.ts` and `planner.spec.ts` reject stale revisions, including shared label changes. `browser.spec.ts` retains input through conflict recovery and requires explicit revision/reload action. |
| Transaction failure | `completion.spec.ts` verifies invalid edits roll back; `rotation.spec.ts` verifies failed batches leave no partial allocation; `data-management.spec.ts` injects a storage failure after dependent history deletion and verifies full rollback and safe retry. |
| Lost responses | `browser.spec.ts` drops committed capture/edit/completion responses, preserves input and retries stable identities; `planner-browser.spec.ts` drops a committed day save and retries without duplication. Completion retry retains exact Undo even after synchronization. |
| Concurrent rollover, Refresh, completion | `rollover.spec.ts`, `refresh.spec.ts`, `completion.spec.ts`, `daily.spec.ts` cover controlled midnight/gap recovery, concurrent/replayed calls, exact Undo and unique results. `rotation.spec.ts` injects completion between snapshot and commit. Phases 7 and 11 verify live completion, current-day ensure-today and Refresh contention through independent sessions. |
| Second-session focus/reconnect | `release-acceptance.spec.ts` opens separate browser contexts against one migrated database at both sizes. Session one reorders and completes; session two receives a bubbling visibility event and sees the saved order/completion. Offline/online events then reveal exact Undo from session one. Full saved-plan equality checks prove synchronization/reload did not replace assignments or change their facts. The test deadline precedes the first 30-second periodic sync. Visibility is simulated, not a physical device focus check. |
| Stories 1-9 | `browser.spec.ts` and `data-management-browser.spec.ts`: sign in/out, Board/List/Task capture, details, labels, checklist gate, pointer/menu/keyboard movement, cancellation, deletion, failed saves and reload. |
| Stories 10-16 | `planner-browser.spec.ts`, `daily-browser.spec.ts`: categories, Daily List settings, reusable templates, contributing List order, weekday/date assignment and blank-day editing. |
| Stories 17-25 | `rotation.spec.ts`, `refresh.spec.ts`, `daily-browser.spec.ts`, `planner-browser.spec.ts`: persisted rotation, manual movement, postponement, skip, explicit Refresh, completion and Undo. |
| Stories 26-30 | `schedule-browser.spec.ts`, `rollover-browser.spec.ts`: windows, overlaps, deadlines, Missed, date navigation, saved past plans and future previews, recovery and reload. |
| Stories 31-32 | Reliability rows above: safe stable retries, conflicts, retained failed input and second-session synchronization. |

Browser workflows run at 1280px desktop and 390px mobile viewport with touch
enabled where specified. Keyboard activation/menu movement and touch alternatives
are exercised by `browser.spec.ts`, `refresh.spec.ts` and the new two-session test.
These are Chromium emulations, not physical laptop/phone or cross-browser evidence.

## Deferred scenarios and deployment checks

- Product deferrals: A15-A17 and A20-A22; habits/streak displays in A14 and
  reminder/habit behavior in A18. No history browser/restoration, native widgets,
  alarms or reminders were added.
- Ticket 11 live checks passed in the owner's provisioned disposable project:
  four API/browser checks in Phase 7 and three planner contention checks in Phase
  11, with `LIVE=1` and credentials supplied only in the owner's terminal. Skipped
  local tests were not counted as passing live evidence. Controlled clock-boundary
  recovery remains local evidence; the live contention run used the saved current
  day rather than waiting for a real midnight boundary.
- Ticket 12 deployment scope: hosted Cron/Vault/HTTP execution, Cloudflare direct
  route reloads, production persistence and real laptop/phone workflows remain
  unverified. Do not declare the release usable from this local report.

No application defect was demonstrated by the initial local acceptance checks.
Subsequent live testing exposed the save/completion race recorded below. The
ticket 11 gate was closed only after the required live checks passed. The
production deployment gate remains open.

## 2026-12-28 live follow-up and browser-test fixes

Owner-reported setup and manual evidence: a disposable `do-it-test` project in
`eu-west-1`, closed registration, a confirmed provisioned owner, all ten migrations
applied via SQL Editor, local publishable-key configuration and deployed planner.
The owner successfully signed in, captured a Board/List/Task, reloaded, signed out
and signed back in with the captured work retained. This is reported manual
evidence, not an agent-executed production check.

Owner command:
`npx.cmd playwright test tests/live.spec.ts tests/browser.spec.ts --workers=1`
with live mode and test credentials supplied in the owner's terminal.
Initial reported outcome after credential correction: 2 live API tests passed,
2 live browser tests failed; later passing reruns are recorded below.
The API passes cover closed registration, unauthenticated denial, authenticated
capture/replay and independent-session completion, retry and exact Undo.

The mobile browser failure reproduced locally after seeding an existing Board:
the test incorrectly expected its Home Board to be first in the entire workspace
after moving it before its Work Board. The assertion now checks the relative
Home/Work order for that run, keeping unrelated Boards intact. Both local browser
variants retain an existing Board as regression coverage.

The reported desktop run exhausted its 30-second limit during organization editing.
The test now allows 120 seconds in live mode for the sequential hosted requests.
A controlled planner-response gate also confirms that renaming a Board changes
the open dialog's accessible name before synchronization and dismissal finish.
Tests now wait for the dialog itself to close rather than only its old name to
disappear, preventing premature reopening while the save is pending.

Verification after fixes: focused browser suite 2 passed; typecheck and lint
passed. Full local suite: 79 passed, 2 live tests skipped, 0 failed. The owner's terminal credentials were not
available to the agent, so the live rerun was outstanding at that stage. No application
data was deleted or production deployment performed.

### Save/completion race exposed by the next live run

The owner's next run reported 3 passed and 1 failed: both live API tests and the
390px browser workflow passed. The 1280px workflow reached its final Task completion
but the Edit card stayed visible. A focused isolated test reproduced the exact
failure with one Task and a 1.5-second delay on workspace HTTP responses after
saving details:
`npx.cmd playwright test tests/save-completion-browser.spec.ts --grep '1280' --workers=1`.
Before the fix it failed with expected Edit button count 0, received 1.

Root cause: the shared Task editor marked a successful edit Saved and enabled
Close before workspace invalidation finished. Completing immediately from the
underlying Board could therefore submit the card's stale revision and be rejected.
The editor now keeps the save pending until workspace and planner synchronization
finish, then reports Saved. This preserves server revision checks and prevents
premature completion controls from using a locally stale revision.

`save-completion-browser.spec.ts` covers save, close, immediate Board completion,
absence of completion failure, exact Undo and reload at 390px touch and 1280px.
The transport delay reproduces network latency; every operation still reaches the
migrated PostgreSQL database. This is a regression for an application defect,
distinct from the prior populated-workspace and dialog-selector test fixes.

Post-fix focused browser suites: 4 passed. Full local suite: 81 passed, 2 live tests
skipped, 0 failed (2.3 minutes). Typecheck, lint and production build passed; build
emitted dependency directive and chunk-size warnings. A fresh
live rerun and independent planner contention checks were outstanding at that stage.

Review found a related recovery gap: query invalidation suppresses refetch errors
by default. Awaiting it alone could report Saved after a failed view refresh.
The editor now requests refetch error propagation and retains the original save
payload/request identity until synchronization succeeds. A failed synchronization
therefore exposes the existing save-retry UI; retry replays the exact successful
mutation rather than submitting a second edit. Starting any save also clears a
previous Saved indicator, including when saving unchanged details again.

Recovery regressions at both viewport sizes inject HTTP 503 workspace reads after
a successful edit, assert the visible failure and disabled editor completion,
restore the transport, assert identical retry request IDs, then complete, Undo and
reload. Both the suppressed-error case and stale Saved indicator were observed
failing before their fixes. Updated recovery suite: 4 passed. Final full local
suite: 83 passed, 2 live tests skipped, 0 failed (2.3 minutes). Typecheck, lint and
production build passed again after the recovery fixes. The live rerun remains
pending at that point; the release remained blocked.

### Phase 7 live rerun: all four tests passed

Owner reports the rerun of
`npx.cmd playwright test tests/live.spec.ts tests/browser.spec.ts --workers=1`
passed all four tests in 1.1 minutes: mobile browser 33.1 seconds, desktop browser
26.1 seconds, owner/registration API 1.5 seconds and independent completion/Undo
API 2.8 seconds. This confirms the fixed save/completion path in the live browser
workflows. These are owner-run results, not agent-executed live tests.

At this stage the migration/typecheck/lint/build/API/browser gate was satisfied.
Guided planner workflows and independent planner contention were still outstanding;
the following phases record their completion.

### Phase 8 live manual planner workflow

Owner confirms the guided workflow passed: capture four ordinary Tasks in a new
Planning queue, map it to a category, create an Acceptance Day template with one
N=3 Planning Block, apply it to today and observe the first three Tasks once each.
The same three assignments survive reload and navigation; the fourth remains on
Boards without automatic allocation. This is owner-reported manual evidence.

### Phase 9 live postponement, capacity and Undo

Owner confirms postponing Plan task 1 moves it to Postponed until Tomorrow and
leaves only Plan tasks 2 and 3 active. Two explicit Refresh operations do not fill
the spent slot with Plan task 4. Completing Plan task 2 leaves only Plan task 3;
immediate Undo restores Plan tasks 2 and 3 while preserving the postponement.
Reload and Board navigation retain these facts and all four incomplete Tasks.
This is owner-reported live manual evidence.

### Phase 10 live independent browser sessions

Owner confirms normal and private browser sessions stayed consistent on focus
without explicit Refresh/Synchronize. Adding Plan task 4 manually and moving it
between Plan tasks 2 and 3 appeared in the other session in the same order.
Completion from the second session removed it in the first; exact Undo restored
the same order in both, and reload retained it. Plan task 1 remained postponed.
This is owner-reported live manual evidence using separate Auth sessions on one
computer, not a physical two-device check.

### Phase 11 live planner contention

`tests/planner-reliability.spec.ts` runs through the authenticated planner API
using two independent Supabase clients in live mode. In local mode the same
assertions use isolated migrated PostgreSQL and the shared planning orchestration;
local connections remain serialized by PGlite.

The three cases verify simultaneous ensure-today launches converge without
reallocating a saved plan, duplicate concurrent Refresh requests and later replay
preserve assignments without another revision change, and distinct competing
Refresh requests reject one stale revision and recover after a fresh read.
An initial Refresh reconciles genuine vacancies before retry invariants are
asserted. The tests do not delete data, alter templates or change the owner clock.
They execute explicit Refresh, which may fill legitimate vacancies as in the app.
The current day must contain assignments, as prepared in Phases 8–10, so the
duplicate/order assertions cannot pass solely on an empty plan.
Review strengthened the duplicate-request assertions to compare full concurrent
and replay responses. Revision advancement is compared with one preceding stable
Refresh through the public API, detecting double application without hardcoding
internal revision increments.

Local focused result: 3 passed, including the populated-day precondition. Full
local suite: 86 passed, 2 live tests skipped, 0 failed (2.6 minutes). Typecheck and
lint passed. Owner-run live execution passed all three cases in 22.3 seconds:
launches 7.1 seconds, duplicate Refresh 8.9 seconds and stale-revision recovery
4.2 seconds. Live contention exercises the shared ensure-today operation on the
current date; fresh-plan creation, controlled midnight/gap recovery and trusted
scheduler interleavings remain covered by local `rollover.spec.ts`. Actual hosted
Cron/Vault/HTTP scheduling and physical-device verification remain ticket 12 work.

### Phase 12 final sign-off

All five ticket 11 acceptance criteria are checked against the agreed API and
browser boundaries. Both automated live commands and the guided manual checks
are owner-reported evidence; local runs and regression failures/fixes were
agent-executed. No secrets are recorded in this report.

Ticket 11 is resolved. No deployment has been performed and Release 1 has not
been declared production-usable. Ticket 12 retains hosted Cron/Vault/HTTP,
Cloudflare routing/persistence and physical laptop/phone verification. UI/UX
redesign is pending a separate ticket per the owner's preference. Stopped after
ticket 11.
