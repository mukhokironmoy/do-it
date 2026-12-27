# 07: Daily Lists and recurring activities

**What to build:** Mix mandatory routines and rotating work with ordinary allocations. Stories 8, 11–12, 19–20, 23, 25 and A04–A05, A13–A14, A23.

**Blocked by:** 06

**Status:** resolved

- [x] Configure Daily Lists, recurrence kind, allowance and finish-cycle or wrap mode. Preserve recurrence between Daily Lists. Confirm loss before moving to Regular and default ordinary conversions to rotational.
- [x] Place mandatory work once outside N in the first compatible Block or one fallback Dailies Block, including blank days. Skip today stays incomplete through refresh and yields one fresh occurrence tomorrow.
- [x] Alternate eligible Daily Lists before Regular Lists within N. Enforce each allowance across Blocks, reset daily and suppress rotations on blank days. Postponed rotating work retains precedence and consumes today's slot.
- [x] Track mandatory occurrences by date and rotational occurrences by cycle. Carry incomplete progress forward and reset fresh checklists. Completing Chest alone leaves Abs and Shoulders next in the three-activity example.
- [x] After completing Abs and Chest with allowance two, finish-cycle selects Back alone and wrap selects Back plus next-cycle Abs. Credit early completions to the correct cycle. Never select or complete one definition twice on a date.
- [x] API tests cover direct Board completion, concurrent retries, immediate Undo and surviving cycle credits. Browser tests verify reusable definitions and synchronized views.

## Comments

- Implemented Daily List settings and confirmed conversions, dated/cycle occurrences, mandatory fallback and Skip today, shared allowances, partial cycles, both boundary modes, reusable checklists, exact completion retries and Undo.
- Eleven Daily List API scenarios and desktop/touch browser workflows verify the acceptance criteria against clean migrated PostgreSQL test databases, including template changes, saved views, conversion progress and surviving cycle credits.
- Final verification: `npm run typecheck`, `npm run lint`, `npm run build` pass; `npx playwright test --workers=2` finishes with 52 passed and 2 live tests skipped. `git diff --check` passes.
- Live independent-session Supabase contention remains unverified: the two existing live tests require a configured disposable project. PGlite serializes test transactions.

### Standards review

No documented-standard violations. Consolidated the duplicated Dailies Block creation identified as a smell heuristic into one private operation. The follow-up review reports no remaining standards findings.

### Spec review

Fixed incompatible occurrence references after recurrence changes, duplicate same-date completion across conversion, stale checklist progress on conversion, and exact Undo after conversion. Regression tests cover each path; the follow-up review reports no remaining material findings.

Review totals: Standards 0 remaining (1 smell resolved); Spec 0 remaining (4 correctness findings resolved).
