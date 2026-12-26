# 05: Automatic allocation and Horizontal Rotation

**What to build:** Generate today's automatic workload from Regular Lists and resume fairly across Blocks and dates. Covers stories 17–18 and A01–A03, A06.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Use server-side planning on a consistent snapshot and commit atomically against its revision. Retry stale calculations. Reopening a generated day cannot regenerate or duplicate work.
- [ ] Select the top eligible Task in circular List order. Skip empty, unmapped, excluded and already selected work. Stop after an empty pass. Blank days suppress automatic selection.
- [ ] With four populated queues and two Blocks of three, produce I1 P1 C1 then S1 I2 P2. After all six completions the next compatible allocation begins C2 S2.
- [ ] Share progress by category across templates. Preserve original automatic order and charged Block independently of display. Allocation, manual extras and direct unallocated completions never advance committed rotation.
- [ ] Test all five partial completion rows in the parent spec with controlled dates, including equivalent same-day Undo paths. Resume at the earliest unfinished assignment, retain the start if none completed and continue after the last when all completed.
- [ ] Browser verification shows the same saved checklist after reload. Completing work never refills a slot.
