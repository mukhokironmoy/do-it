# 05: Automatic allocation and Horizontal Rotation

**What to build:** Generate today's automatic workload from Regular Lists and resume fairly across Blocks and dates. Covers stories 17–18 and A01–A03, A06.

**Blocked by:** 04

**Status:** resolved

- [x] Use server-side planning on a consistent snapshot and commit atomically against its revision. Retry stale calculations. Reopening a generated day cannot regenerate or duplicate work.
- [x] Select the top eligible Task in circular List order. Skip empty, unmapped, excluded and already selected work. Stop after an empty pass. Blank days suppress automatic selection.
- [x] With four populated queues and two Blocks of three, produce I1 P1 C1 then S1 I2 P2. After all six completions the next compatible allocation begins C2 S2.
- [x] Share progress by category across templates. Preserve original automatic order and charged Block independently of display. Allocation, manual extras and direct unallocated completions never advance committed rotation.
- [x] Test all five partial completion rows in the parent spec with controlled dates, including equivalent same-day Undo paths. Resume at the earliest unfinished assignment, retain the start if none completed and continue after the last when all completed.
- [x] Browser verification shows the same saved checklist after reload. Completing work never refills a slot.

## Comments

- Implemented server-side TypeScript selection in a Supabase Edge Function, with service-only snapshot/atomic commit operations, owner-derived authorization, revision invalidation and bounded stale retries. Persisted category, original sequence and charged Block independently of placement. Generated days, including blank and empty days, cannot regenerate.
- Rotation evidence: all five controlled-date completion rows and all five equivalent immediate Undo paths; four queues/two Blocks and C2/S2 continuation in another template; exclusions, unmapped/empty queues, blank days, manual extras/direct completions and display movement. Database boundary tests verify stale retry, rollback of an invalid batch, server-only commits and replay safety. Browser checks at 390px and 1280px verify saved automatic order after reload and no refill after completion or synchronization.
- Verification: typecheck, lint (including Edge Function code), production build and the full Playwright suite (29 passed, two live-only tests skipped). Migrations apply to clean isolated PostgreSQL databases during the suite. Live Supabase deployment and independent-session contention checks require configured credentials; PGlite serializes test transactions. README records Edge Function deployment and this verification boundary.
- Post-commit review: Standards reported one minor duplicated test setup, now consolidated into the shared fixture; Spec reported no findings. Strengthened the movement test to cross Blocks while retaining original automatic charge and sequence. The affected rotation suite and typecheck were rerun after review cleanup.
