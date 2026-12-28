# Release 1 progress

| Ticket | Status | Notes |
| --- | --- | --- |
| [01: Private application and basic task capture](issues/01-private-task-capture.md) | resolved | Existing foundation. |
| [02: Task details, checklists and completion](issues/02-task-details-completion.md) | resolved | API and desktop/touch checks pass. Independent Supabase-session verification requires live configuration; see ticket comments. |

| [03: Board organization and queue management](issues/03-board-organization.md) | resolved | API, desktop pointer/keyboard and mobile touch workflows pass; live Supabase checks require configuration. |

| [04: Day Templates and manual Daily Tasks](issues/04-templates-manual-plans.md) | resolved | Template/manual planner API and desktop/touch workflows pass, including snapshots and save retry; live Supabase checks require configuration. |

| [05: Automatic allocation and Horizontal Rotation](issues/05-horizontal-rotation.md) | resolved | Server-side selection, atomic revision checks, all partial-completion/Undo examples and desktop/mobile persistence checks pass. Live deployment/session contention requires configured Supabase. |

| [06: Postponement, refresh and manual overrides](issues/06-postpone-refresh.md) | resolved | API, keyboard/touch reload workflows, capacity and template replacement checks pass; live Supabase contention requires configuration. |

| [07: Daily Lists and recurring activities](issues/07-daily-lists.md) | resolved | Mandatory/date and rotational/cycle occurrences, shared allowances, boundaries, retries, Undo and desktop/touch workflows verified; live Supabase contention requires configuration. |

| [08: Deadlines and Schedule for Today](issues/08-schedule.md) | resolved | Dated work, local date/time boundaries, schedule precedence, overlaps, Missed, completion/Undo and desktop/touch previews verified. Live Supabase verification needs configuration. |

| [09: Safe deletion and cross-type task management](issues/09-safe-data-management.md) | resolved | Atomic cascade previews/confirmation, rollback/retry/ownership, conversion history and desktop/touch cancellation verified. Review fix covers moved-List origin history. Full suite: 71 passed, two live tests skipped; live Supabase contention requires configuration. |

| [10: Midnight rollover and downtime recovery](issues/10-rollover-recovery.md) | resolved | Shared recovery, mandatory misses/skips, gap preservation, trusted scheduling, midnight interleaving and desktop/touch history/future navigation verified. Hosted Cron and live contention require configured Supabase. |

| [11: Cross-device reliability and Release 1 acceptance](issues/11-release-acceptance.md) | ready-for-human | Local typecheck, lint, build and 83 tests pass; 2 live tests skipped locally. Owner reports live API and mobile browser passes. Save/completion race and failed-sync recovery fixed with latency/retry regressions; live browser rerun and rollover/Refresh contention remain outstanding. Evidence in [acceptance.md](acceptance.md). Release blocked. |

Remaining work and dependencies are recorded in the other files under `issues/`. Stopped after ticket 11; ticket 12 remains blocked.

