# 07: Daily Lists and recurring activities

**What to build:** Mix mandatory routines and rotating work with ordinary allocations. Stories 8, 11–12, 19–20, 23, 25 and A04–A05, A13–A14, A23.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Configure Daily Lists, recurrence kind, allowance and finish-cycle or wrap mode. Preserve recurrence between Daily Lists. Confirm loss before moving to Regular and default ordinary conversions to rotational.
- [ ] Place mandatory work once outside N in the first compatible Block or one fallback Dailies Block, including blank days. Skip today stays incomplete through refresh and yields one fresh occurrence tomorrow.
- [ ] Alternate eligible Daily Lists before Regular Lists within N. Enforce each allowance across Blocks, reset daily and suppress rotations on blank days. Postponed rotating work retains precedence and consumes today's slot.
- [ ] Track mandatory occurrences by date and rotational occurrences by cycle. Carry incomplete progress forward and reset fresh checklists. Completing Chest alone leaves Abs and Shoulders next in the three-activity example.
- [ ] After completing Abs and Chest with allowance two, finish-cycle selects Back alone and wrap selects Back plus next-cycle Abs. Credit early completions to the correct cycle. Never select or complete one definition twice on a date.
- [ ] API tests cover direct Board completion, concurrent retries, immediate Undo and surviving cycle credits. Browser tests verify reusable definitions and synchronized views.
