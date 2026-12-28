# 04: Integrated UI/UX acceptance and regression gate

**Type:** verification

**Blocked by:** 03

**Status:** ready-for-agent

## What to verify

Use [spec](../spec.md), [UI/UX §14](../../../docs/UI-UX.md), [prototype](../../../docs/prototype.html) and [Release 1 acceptance](../../release-1/acceptance.md). This is a corrective acceptance gate before [Ticket 12](../../release-1/issues/12-deploy-verify.md), not deployment. Fix in-scope regressions or return to the relevant ticket; do not widen scope to pass a visual reference.

- Review production application against approved original design at 1440×900, 1280×800, tablet and 390×844, with light/dark/system and accent presets, keyboard/pointer/touch. Include actual populated and empty states, long text, many boards/lists, overflow, resized and collapsed panels, hover/focus menus, desktop/modal and mobile/full-screen editors, mobile navigation and overview drawers. Record screenshots or reproducible review evidence; verify visual defects fixed. No mock production data or prototype simulation.
- Functional walkthrough: private sign-in, saved today, desktop/mobile navigation, Board capture at both ends, movement/reorder/conversion/date warnings/delete cancellation and confirmed cascade preview, task autosave under failures/retries/conflict, dual dates/checklists/occurrence completion and exact Undo, template selection/weekday/date overrides/cancel/apply, blank and generated plan, manual extras, N numeric, moves, skip/postpone/restore under approved scope, Refresh twice, template change, history/future inspection, schedule overdue/Missed/overlaps and no double count. Reload and independent sessions preserve real state; no silent writes on cancel/navigation; verify failed and unconfirmed actions recover.
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` from clean configured environment. Compare actual counts with baseline; retain full API/database/browser tests (including five next-day horizontal rotation examples, mandatory fallback, allowance/cycle, repeated compatible categories, partial-progress and Undo, schedule precedence, safe deletion, midnight/downtime, idempotency/ownership). New tests must cover revised workflows. Do not hide skipped/failing tests or weaken earlier assertions.
- Where configured, repeat affected live Supabase independent-session security, stale revision/retry, autosave-completion, planner restoration and cross-device persistence checks. Do not require production credentials or deploy here; use permitted isolated environment/owner-provided checks and keep secrets out of repo. Distinguish emulated touch/mobile from physical-device evidence. Explicitly record any unavailable live/device validation and obtain owner acceptance of a limitation before calling it ready; actual production verification remains 12.
- Reconcile all decision-register items and deferred requirements in acceptance record, including any approved differences from prototype. Audit no later-release placeholders/routes, fabricated progress, client-side scheduler, unapproved schema changes or unintended data migration.

## Acceptance

- [ ] All applicable UI/UX §14 checkboxes are mapped to concrete observable results; no blocking visual, responsive, data or accessibility regressions.
- [ ] All required baseline and new automated tests, typecheck, lint/build pass; record actual counts, skips, scope and date. Live/device evidence or explicitly accepted limitation documented; never claim an unperformed check.
- [ ] Record evidence and remaining approved limitations in `../acceptance.md`; update milestone map and link results from Release 1 acceptance/map without overwriting prior evidence. Resolve 04 only after successful gate, then release the external dependency for 12.
- [ ] No deployment performed; ticket 12 remains the production deployment/live verification step.
