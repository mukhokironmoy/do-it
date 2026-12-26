# 10: Midnight rollover and downtime recovery

**What to build:** Recover the correct local day after midnight or downtime and inspect past plans. Stories 29–31 and A19, A26.

**Blocked by:** 07, 08

**Status:** ready-for-agent

- [ ] Use the same trusted ensure-today operation for scheduled midnight execution, launch, synchronization and active date changes. Use Asia/Kolkata initially and retain historical local dates.
- [ ] Carry pending ordinary and rotational work forward, restore postponed precedence, retain skips and expire unfinished mandatory occurrences as missed. Update schedule visibility.
- [ ] After missing Tuesday and Wednesday, reopen twice on Thursday. Record applicable mandatory misses once, preserve saved history, create no ordinary plans for the gap and make no false rotation advances.
- [ ] Race two launches with scheduled execution using controlled test time. Verify one current plan, no duplicate occurrences and no unauthorized access to scheduled operations.
- [ ] Browser navigation shows past snapshots, today's recovered plan and future commitments without mutating past days or allocating future work.
