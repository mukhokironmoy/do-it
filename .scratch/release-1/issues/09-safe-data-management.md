# 09: Safe deletion and cross-type task management

**What to build:** Move or permanently remove work while protecting unrelated data and history. Stories 8–9 and A13, A18, A25.

**Blocked by:** 07, 08

**Status:** ready-for-agent

- [ ] Confirm permanent Task, List and Board deletion with descendant counts and history impact. Distinguish recurring definition deletion from occurrence Undo. Cancellation leaves all state intact.
- [ ] Atomically remove owned descendants, affected assignments, occurrences, completions and scheduling references. Repair rotation starts and template eligibility. Refresh may fill freed slots. Preserve unrelated history.
- [ ] Allow dates only on ordinary Tasks. Show dates that would be removed before a dated Regular-to-Daily move. Cancel preserves them and confirm converts to rotational by default.
- [ ] Verify Daily-to-Regular warning, Daily-to-Daily preservation, retained compatible metadata and unchanged historical origin. Reconcile incompatible pending placement on refresh.
- [ ] Test rollback, retry and foreign-owner rejection via the API. Exercise confirmation and cancellation on desktop and mobile.
