# 02: Task details, checklists and completion

**What to build:** Edit and complete ordinary Tasks from Boards with immediate Undo. Covers stories 5, 6, 25, 31–32 and A06, A12.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Open a compact card and edit title, description, reusable colored labels, numerical priority and checklist. Reload and verify the summary and progress.
- [ ] Attempting completion with outstanding items opens the checklist. The server rejects bypass attempts. Checking the final item enables explicit parent completion.
- [ ] Completing a simple Task removes it from the active queue. Save one effective completion with title, origin Board and List, type, instant and owner-local date. Direct completion creates no assignment.
- [ ] Undo the exact completion, restoring the Task and checklist progress. Completing it again succeeds.
- [ ] Test simultaneous completion, duplicate retries, stale edits and failed saves through the API. Verify no partial writes or lost input. Exercise completion and Undo in a browser.
