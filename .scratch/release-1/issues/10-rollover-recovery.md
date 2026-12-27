# 10: Midnight rollover and downtime recovery

**What to build:** Recover the correct local day after midnight or downtime and inspect past plans. Stories 29–31 and A19, A26.

**Blocked by:** 07, 08

**Status:** resolved

- [x] Use the same trusted ensure-today operation for scheduled midnight execution, launch, synchronization and active date changes. Use Asia/Kolkata initially and retain historical local dates.
- [x] Carry pending ordinary and rotational work forward, restore postponed precedence, retain skips and expire unfinished mandatory occurrences as missed. Update schedule visibility.
- [x] After missing Tuesday and Wednesday, reopen twice on Thursday. Record applicable mandatory misses once, preserve saved history, create no ordinary plans for the gap and make no false rotation advances.
- [x] Race two launches with scheduled execution using controlled test time. Verify one current plan, no duplicate occurrences and no unauthorized access to scheduled operations.
- [x] Browser navigation shows past snapshots, today's recovered plan and future commitments without mutating past days or allocating future work.

## Verification

- Read the parent release specification, PRD sections 6.2-6.5, A19/A26 and 14.1-14.2, glossary and ADRs 0001-0003.
- Added migration-backed mandatory applicability dates, idempotent missed-occurrence recovery and a service-role-only scheduled entry point. Launch, synchronization and date navigation share the same TypeScript allocation orchestration with scheduled execution.
- Controlled API tests verify the Asia/Kolkata midnight boundary, launch/scheduler interleaving, postponed precedence, mandatory skips/completions/misses, recurring occurrence reuse, a two-day gap, saved history, no gap plans and no false rotation advances.
- Desktop and touch browser tests verify past snapshots are read only, recovered today persists, future commitments are visible without allocation and synchronization recovers today even while viewing an earlier date. Existing schedule and recurrence tests cover carried progress and schedule visibility.
- Full suite: 76 passed, 2 live tests skipped. Typecheck, lint and production build pass. Migrations apply to clean isolated PostgreSQL databases.
- Added the administrator Cron setup script and Vault/deployment/troubleshooting instructions in README. Hosted Cron/Vault/HTTP execution and independent Supabase-session lock contention remain unverified without provisioned live configuration; PGlite serializes connections.

## Review

Reviewed all session changes from base 9554443. Standards: no documented breaches; one low-severity duplicated browser transport fixture was extracted into a shared adapter for rollover and schedule tests. Spec: no defects or scope creep found. Typecheck and lint pass after the review fix; affected desktop/touch browser workflows pass. Live verification limitations remain as recorded above.
