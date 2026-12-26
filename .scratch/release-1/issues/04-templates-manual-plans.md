# 04: Day Templates and manual Daily Tasks

**What to build:** Configure a reusable day or a blank day, then build and complete a saved checklist manually. Covers stories 2, 10, 13–16, 21 and 25.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Create, rename, edit and delete templates. Configure ordered Blocks with category, name, N and optional contextual times. Map each List to zero or one category from either editor.
- [ ] Include newly mapped Lists by default unless excluded. Configure selection and order independently of Board layout. Unmapping preserves backlog and past records.
- [ ] Resolve date override before weekday default, falling back to blank in the owner timezone. A one-day edit leaves the reusable template unchanged. Deletion clears future references and preserves saved snapshots.
- [ ] Add existing Tasks from Boards or the planner to compatible Blocks. Blank days allow custom Blocks and exceptional placement. Prevent duplicate assignments across Blocks.
- [ ] Persist one dated plan on concurrent opens. Capture assignment origin separately from display position. Completing or undoing in either view updates the other after synchronization.
- [ ] API tests cover precedence, ownership and snapshot persistence. Browser tests cover reload, blank days, template selection and shared card controls at both viewport sizes.
