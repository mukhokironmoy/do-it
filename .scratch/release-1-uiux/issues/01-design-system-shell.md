# 01: Design system and application shell

**Type:** implementation

**Blocked by:** none within this effort; [Release 1 ticket 11](../../release-1/issues/11-release-acceptance.md) (resolved)

**Status:** resolved

## What to build

Use [spec](../spec.md), [UI/UX §§3–4, 12](../../../docs/UI-UX.md) and [prototype](../../../docs/prototype.html). Start in `src/main.tsx`, `src/style.css`; add reusable frontend modules as appropriate. Keep existing auth, routes, QueryClient and workspace invalidation/rollover logic. Establish fresh baseline of existing tests before editing; record any preexisting failure.

- Create semantic tokens for muted blue default, green/purple presets, neutral light/dark surfaces, focus, status, boundaries, label contrast; Inter with system fallback, compact typography, 4px grid, subtle borders/shadows and moderate radius. Use approved target dimensions, adjusting for readable responsive layouts and WCAG AA. Avoid external font dependency if feasible.
- Reusable shell/navigation, headers, buttons, accessible menu, dialog/drawer, confirmation, inputs, chips, progress, collapsible sections, toast, resizer and loading/empty/error primitives as needed by later tickets; implement behaviours when exposed, not just cosmetic stubs. Modal/menu focus, Escape, return focus, keyboard and touch alternatives.
- Desktop collapsible sidebar: actual Daily Tasks and Boards routes, active state, board shortcuts by ID, visible New Board where supported, Settings and sign-out. No dead future pages. Remove top navigation ribbon. Preserve direct board route/selection and refresh.
- Mobile bottom navigation for actual Today/Boards/More paths and separate navigation drawer with board shortcuts/settings; safe-area insets and appropriate touch hit targets. Overview trigger/drawer integrated in 03; coordinate mutually exclusive overlays.
- Settings: Light/Dark/System (listen to preferred scheme while System active), accent presets, persisted owner/device-local preference mechanism with version, safe defaults and clamping. Prepare preferences for expanded/collapsed sidebar and list/overview widths/view settings consumed in 02/03. No preference sync claims, schema migrations or storing auth tokens/task material.
- Main workspace has controlled scroll regions and no unwanted body horizontal overflow; routes remain private and launch at actual today. Keep sign-in, sign-out, loading/unconfigured/error/retry states and existing keyboard focus behavior. Basic shortcuts only where applicable; no command palette, no override of form typing or browser shortcuts.

## Acceptance

- [x] On representative 1440×900, 1280×800, tablet and 390×844, shell has appropriate navigation, active state, reachability and no unwanted body overflow. Collapsed sidebar still usable with keyboard and assistive labels.
- [x] Theme selection and preset accents render on actual controls and persist after reload; System responds to OS change; invalid storage safely falls back. Correct contrast/focus/disabled states; no flash or unreadable hardcoded light surfaces on changed components.
- [x] Board shortcut opens correct board and direct route reload works; sign-in/out, anonymous protection and saved today behavior unchanged. No unsupported routes or controls.
- [x] Drawer/dialog/menu keyboard navigation, focus containment/return, dismissal and mobile hit areas tested; only one modal overlay owns focus.
- [x] Record typecheck, lint, targeted browser tests and screenshots/known remaining page-specific gaps. Later tickets continue applying tokens to existing views.

## Comments

- 2026-12-28 continuation: Owner approved completing the proposed Playwright browser seam and screenshot fallback. Resumed ticket 01 only from `6fea5d4`; testing visible shell navigation, owner-local appearance preferences, responsive layout and overlay focus through the existing database-backed browser harness. Prior verification blockers below are historical and will be superseded by the continuation results.

- 2026-12-28: Claimed ticket 01 only. Required spec/map, UI/UX, prototype, glossary and ADRs read before code changes. Starting commit: `a214c04726696ec8914ed35171388dcf8595122e`.
- Fresh unchanged baseline: `npm.cmd test` — 86 passed, 2 live-only tests skipped (88 discovered). PowerShell blocks `npm.ps1`; commands use `npm.cmd` without changing execution policy.
- Implemented sidebar/board-ID shortcuts/New Board focus, tablet rail, mobile bottom navigation and native left drawer, appearance Settings, validated versioned owner/device-local preferences and local Inter assets extracted from the supplied prototype. Existing auth, QueryClient, server APIs and planning logic retained. No subsequent ticket or deployment started.
- Typecheck, lint and production build pass. Build reports bundle-size and dependency `use client` directive warnings. Targeted capture/completion and Daily List browser regressions pass at 390/1280 (4 tests). Initial mobile regressions exposed duplicate accessible navigation during drawer activation; fixed with pre-paint modal activation and explicit inert/ARIA-hidden background. Mobile sign-out regression now opens More.
- Validation still in progress: full final regression and implement-skill two-axis code review. New Playwright shell/preference/focus tests await confirmation of the public browser seam requested under the TDD skill. In-app Browser setup returned “No browser is available”; runtime discovery returned no browsers, so interactive visual checks/screenshots are not yet verified. Do not interpret this ticket as accepted until remaining evidence is recorded.

- 2026-12-28 continuation completed: owner-approved Playwright fallback captured 42 screenshots. Ten new browser acceptance checks pass within the final full run: **96 passed, 2 live-only skipped**. Tests first exposed modal endpoint and focus-return defects; shared containment and explicit native dialog dismissal fixed them. Standards and Spec continuation reviews each report no actionable findings. All five ticket acceptance items are now checked; no later ticket or deployment was started.

## Answer

Ticket 01 is **resolved**. The earlier test-seam and screenshot blockers are cleared by the owner's explicit continuation approval and the completed Playwright fallback. Initial implementation: `4e9e65a` and `6fea5d4`. Browser acceptance, evidence and modal fixes: `d99fae7`; final evidence/status recorded on top.

### Changes

- Retained the previously implemented semantic tokens, local Inter, desktop sidebar/compact rail, board shortcuts, mobile Today/Boards/More, navigation drawer and appearance Settings.
- Added ten acceptance tests in [shell-browser.spec.ts](../../../tests/shell-browser.spec.ts) using the existing database-backed browser seam. No production fixtures or planner mock implementation were added.
- Added shared Tab/Shift+Tab containment for the navigation, task, organization and deletion dialogs. Explicitly close native task/deletion dialogs before returning control so focus returns to the invoking button. Existing unsaved task-editor Escape protection, save/cancel gates, mutation payloads and deletion impacts remain unchanged.
- Captured 42 screenshots and inspected representative full-resolution images across all four sizes and both themes. [Evidence index and reproduction instructions](../evidence/ticket-01/README.md).

### Acceptance evidence

| Acceptance check | Result |
| --- | --- |
| Representative dimensions, navigation, reachability and overflow | Passed at **1440x900, 1280x800, 820x1180 and 390x844** in both Light and Dark. Tests assert no body horizontal or vertical overflow, active Board-ID selection, long names, fourteen shortcut entries and footer reachability. Desktop 240px/56px collapse persists across reload and remains keyboard/accessibly named; tablet uses the 56px rail; phone exposes Today/Boards/More and separate drawer. |
| Themes, accents, System, storage and contrast | All six Light/Dark x blue/green/purple combinations persist after reload and change actual selected navigation colors. First appearance-frame background is correct after reload; System follows dark/light OS changes while explicit Light remains Light. Malformed JSON, null/array values, unknown versions/values and foreign-owner keys fall back safely. Stored widths clamp to approved ranges. Unavailable preference storage retains usable in-session controls and reports failure. Local Inter loads. Selected navigation, normal surface text and muted copy meet at least 4.5:1 measured text contrast in tested combinations; visible focus is asserted. This is scoped shell verification, not a complete application accessibility certification. |
| Board routes, auth and saved today | Shortcuts select correct board ID, survive direct-route reload, and fall back consistently for invalid/deleted IDs. New Board focuses real capture. Sign-in/out and private route protection pass at all four sizes. Workspace load/retry and local sign-out failure recovery pass. Existing saved-today, rollover, ownership and independent-session regressions all pass. |
| Keyboard, dismissal, touch and exclusive modal | Navigation Tab/Shift+Tab wraps, background cannot take focus, Escape/Close/touch backdrop dismiss, and focus returns to More/Menu. Mobile navigation controls tested at 44px minimum height. Organization/deletion cancellation preserves content and returns focus. Task dialog contains focus and returns it on Close. Only one native modal is present; navigation does not remain open behind the task editor. No new context menu/resizer/overview placeholder is exposed; their page-specific consumers remain in 02/03. |
| Commands, screenshots and remaining page gaps | Typecheck, lint and build pass. Final full regression: **96 passed, 2 skipped** (98 discovered), including all **10** new acceptance tests. Screenshots and visual observations are indexed in the evidence README. Existing page-interior gaps are explicitly documented there for 02/03. |

### Validation commands and limits

- `npm.cmd run typecheck` - passed.
- `npm.cmd run lint` - passed.
- `npm.cmd run build` - passed; existing bundle-size and dependency `use client` directive warnings remain.
- `$env:CAPTURE_UIUX='1'; npm.cmd test` - **96 passed, 2 skipped**, approximately 1.8 minutes. The skips are credential-dependent live Supabase tests; no hosted test or physical-device verification is claimed.
- Focused failing checks were run before their fixes, then rerun successfully for navigation, task, organization and deletion focus behavior. Existing behavioral assertions were retained. The only earlier regression-flow adjustment is opening More to reach mobile sign-out.
- The original fresh baseline was **86 passed, 2 skipped**; the ten added tests account for the increase. Auth, API, planner, recurrence, rollover, save/completion ordering, conflict, idempotency, exact Undo and deletion regression suites remain passing.

### Code review

Initial implementation review covered `a214c04726696ec8914ed35171388dcf8595122e` onward. Continuation review used fixed point `6fea5d4cc45a0e621c48fbf06605aae108a005a2` and reviewed `d99fae7` in parallel Standards and Spec agents, as required by the implement/code-review skills.

#### Standards

No actionable findings: no documented-standard violations or material baseline smells. Shared focus containment and dismissal were reviewed against the actual controls; no concrete regression found.

#### Spec

No actionable findings. Tests and screenshots cover the stated shell acceptance scope, and changes stay within ticket 01. No domain, planner, API or subsequent-ticket implementation was introduced. Both earlier verification findings are closed by the new evidence.

Review totals: **Standards 0; Spec 0**. Final tracker/evidence refresh adds no application behavior.

### Remaining scope

No remaining blocker for ticket 01. Connected interactive Browser was unavailable, but the approved Playwright fallback completed these checks and screenshots. Hosted Supabase and physical-device release checks remain separate gates.

Ticket 02 still owns Board/List independent scrolling/resizing, capture/menu redesign and editor/autosave/full-screen mobile layout. Ticket 03 still owns Daily Tasks/planner layout and the independent overview/right drawer. These visible page-specific gaps do not imply those tickets are done. Stopped after 01; 02-04 and production deployment have not been started.
