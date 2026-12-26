# 03: Board organization and queue management

**What to build:** Organize ordinary work across Boards and Lists with a mouse, keyboard or touchscreen. Covers stories 3 and 7.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Rename and reorder Boards and Lists without changing identities or losing Tasks. Preserve independent queue order after reload.
- [ ] Reorder cards and move between Lists by drag or an accessible menu. For cross-board moves choose the destination Board then List. Append by default and preserve existing metadata.
- [ ] Support horizontal Board and List navigation with one vertical workspace scroll. Verify focus, keyboard and touch alternatives on desktop and mobile layouts.
- [ ] API tests verify atomic moves, invalid destination rejection and safe retry. Browser tests verify persisted order and cancellation without changes.
