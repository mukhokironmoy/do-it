# Release 1 UI/UX — progress and dependencies

Status: ready-for-agent

This effort is a pre-deployment refinement of Release 1, not a new release. The [main specification](spec.md), [approved UI/UX](../../docs/UI-UX.md) and [prototype](../../docs/prototype.html) govern implementation, subject to the accepted Release 1 domain contract. [Ticket 11](../release-1/issues/11-release-acceptance.md) is resolved; start with 01. [Ticket 12](../release-1/issues/12-deploy-verify.md) must wait until 04 is resolved.

| Ticket | Type | Status | Blocked by |
| --- | --- | --- | --- |
| [01 — Design system and application shell](issues/01-design-system-shell.md) | implementation | resolved | Release 1 11 (resolved) |
| [02 — Boards and task management](issues/02-boards-task-management.md) | implementation | resolved | 01 |
| [03 — Daily Tasks and planner](issues/03-daily-tasks-planner.md) | implementation | needs-info | 02 |
| [04 — Integrated UI/UX acceptance](issues/04-uiux-acceptance.md) | verification | ready-for-agent | 03 |

Pick the lowest-numbered unblocked ticket; claim it before edits, record implementation and actual evidence under Comments/Answer, resolve it and update this map. After 04, update Release 1 map and acceptance record with the milestone outcome and clear the external deployment blocker only if acceptance is met. Do not start ticket 12 merely because original ticket 11 was resolved.

Ticket 01 resolved after 96 passing local checks (2 live-only skips), 42 screenshots and Standards/Spec review. See its Answer and evidence index. Work stopped after 01 at the owner's request; no subsequent ticket or deployment was started.

Ticket 02 resolved after **110 passing local checks and 2 live-only skips**, 28 reviewed screenshots, and separate Standards/Spec review. All three review findings were fixed and re-reviewed; no open findings remain. See the ticket Answer and evidence index. **Stop after 02:** do not claim/start 03 or deploy without explicit owner approval. Hosted and physical-device gates remain separate.

2026-12-29: Owner explicitly authorized 03 only. Its API-first D09 check reproduced an existing `move` acceptance of a skipped mandatory assignment (disposition becomes active). Ticket 03 is **needs-info**, awaiting approval for a backend guard or explicit restore deferral; no application/migration changes or subsequent ticket/deployment work performed. See ticket 03 Answer for reproduction, baseline and validation. Ticket 04 and deployment remain blocked.
