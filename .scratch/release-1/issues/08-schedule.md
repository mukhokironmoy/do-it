# 08: Deadlines and Schedule for Today

**What to build:** Manage dated ordinary work separately from automatic Blocks. Stories 26–29 and A10–A11, A24.

**Blocked by:** 06

**Status:** resolved

- [x] Edit a Deadline with optional time, a Scheduled Commitment or both. Reject incomplete or reversed windows. Allow manual early selection and completion while excluding dated Tasks from automatic allocation.
- [x] Show overlaps independently. Sort timed entries chronologically then date-only entries by descending priority with due date and stable identity resolving ties. Show the applicable window, Before time or Due today.
- [x] Display one active entry with both properties when applicable. Reconcile Block placement when dates change. Completion and Undo respect checklist gates and update all views.
- [x] Keep overdue deadlines visible. Show unresolved past commitments under Missed until completed, rescheduled or deleted. A missed window alone never makes a Task overdue.
- [x] Preview future commitments and template assignments without generating future ordinary plans. Verify local date boundaries through the API and the collapsible schedule above mobile Blocks and beside desktop Blocks in browser tests.

## Comments

Implemented ordinary-only Deadline and complete Scheduled Commitment fields, owner-local validation and schedule projection. Timed entries use applicable times; date-only ties use descending priority, due date and stable identity. One entry carries both date properties, with independent Missed and overdue states. Pending automatic placement releases capacity when dates are added; saved manual early placement yields to schedule precedence and returns when dates change. Assignment history survives completion, Undo and subsequent date edits.

Verified API behavior against freshly migrated isolated PostgreSQL databases: invalid windows, dual dates, early selection/completion, overlaps, ordering/ties, overdue and Missed visibility, completion/Undo, rescheduling, date edits after Undo, manual placement restoration, future previews without future plans, local midnight/due-time boundaries, retries, rollback, conflicts and ownership. Desktop (1280) and touch (390) workflows verify editing, collapsible placement, date-only/timed labels, checklist gates, completion/Undo, Board agreement, reload and future template previews.

Typecheck, lint and production build pass (existing dependency directive warnings only). Initial full suite: 59 passed, two live Supabase tests skipped, one keyboard focus regression found. Fixed the dialog close/focus sequence; all six affected browser workflows pass on rerun. Final full-suite and independent review results follow below. Live Supabase lock contention requires provisioned credentials. Permanent deletion and scheduled rollover operations remain tickets 09 and 10; schedule entries are derived from surviving Task definitions and need no separate deletion references. Stopped after ticket 08.

Independent review: Standards found no actionable violations or material smells. Spec found two P2 cases: date-released work was unavailable to the manual-selection UI, and removing dates could restore automatic work above N. Fixed both with shared manual candidate selection, capacity-aware restoration and preservation of detached placement on Undo. Date-released manual extras also no longer advance Horizontal Rotation. Added API regressions for available/spent capacity and rotation, and desktop/touch regressions for early selection from both views. Spec follow-up review found no remaining actionable issues. All 36 affected API/planning tests and both schedule browser workflows pass.

Final verification: `npm run typecheck`, `npm run lint`, `npm run build` and `npx playwright test --workers=2` pass. Full suite: 62 passed, two live Supabase tests skipped because live configuration is not provided. Standards follow-up: no actionable findings. Spec follow-up: both P2 findings addressed, no remaining actionable findings. Review fixes are committed on top of the implementation.
