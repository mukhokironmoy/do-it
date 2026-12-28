# 01: Design system and application shell

**Type:** implementation

**Blocked by:** none within this effort; [Release 1 ticket 11](../../release-1/issues/11-release-acceptance.md) (resolved)

**Status:** claimed

## What to build

Use [spec](../spec.md), [UI/UX §§3–4, 12](../../../docs/UI-UX.md) and [prototype](../../../docs/prototype.html). Start in `src/main.tsx`, `src/style.css`; add reusable frontend modules as appropriate. Keep existing auth, routes, QueryClient and workspace invalidation/rollover logic. Establish fresh baseline of existing tests before editing; record any preexisting failure.

- Create semantic tokens for muted blue default, green/purple presets, neutral light/dark surfaces, focus, status, boundaries, label contrast; Inter with system fallback, compact typography, 4px grid, subtle borders/shadows and moderate radius. Use approved target dimensions, adjusting for readable responsive layouts and WCAG AA. Avoid external font dependency if feasible.
- Reusable shell/navigation, headers, buttons, accessible menu, dialog/drawer, confirmation, inputs, chips, progress, collapsible sections, toast, resizer and loading/empty/error primitives as needed by later tickets; implement behaviours when exposed, not just cosmetic stubs. Modal/menu focus, Escape, return focus, keyboard and touch alternatives.
- Desktop collapsible sidebar: actual Daily Tasks and Boards routes, active state, board shortcuts by ID, visible New Board where supported, Settings and sign-out. No dead future pages. Remove top navigation ribbon. Preserve direct board route/selection and refresh.
- Mobile bottom navigation for actual Today/Boards/More paths and separate navigation drawer with board shortcuts/settings; safe-area insets and appropriate touch hit targets. Overview trigger/drawer integrated in 03; coordinate mutually exclusive overlays.
- Settings: Light/Dark/System (listen to preferred scheme while System active), accent presets, persisted owner/device-local preference mechanism with version, safe defaults and clamping. Prepare preferences for expanded/collapsed sidebar and list/overview widths/view settings consumed in 02/03. No preference sync claims, schema migrations or storing auth tokens/task material.
- Main workspace has controlled scroll regions and no unwanted body horizontal overflow; routes remain private and launch at actual today. Keep sign-in, sign-out, loading/unconfigured/error/retry states and existing keyboard focus behavior. Basic shortcuts only where applicable; no command palette, no override of form typing or browser shortcuts.

## Acceptance

- [ ] On representative 1440×900, 1280×800, tablet and 390×844, shell has appropriate navigation, active state, reachability and no unwanted body overflow. Collapsed sidebar still usable with keyboard and assistive labels.
- [ ] Theme selection and preset accents render on actual controls and persist after reload; System responds to OS change; invalid storage safely falls back. Correct contrast/focus/disabled states; no flash or unreadable hardcoded light surfaces on changed components.
- [ ] Board shortcut opens correct board and direct route reload works; sign-in/out, anonymous protection and saved today behavior unchanged. No unsupported routes or controls.
- [ ] Drawer/dialog/menu keyboard navigation, focus containment/return, dismissal and mobile hit areas tested; only one modal overlay owns focus.
- [ ] Record typecheck, lint, targeted browser tests and screenshots/known remaining page-specific gaps. Later tickets continue applying tokens to existing views.

## Comments

- 2026-12-28: Claimed ticket 01 only. Required spec/map, UI/UX, prototype, glossary and ADRs read before code changes. Starting commit: `a214c04726696ec8914ed35171388dcf8595122e`.
- Fresh unchanged baseline: `npm.cmd test` — 86 passed, 2 live-only tests skipped (88 discovered). PowerShell blocks `npm.ps1`; commands use `npm.cmd` without changing execution policy.
- Implemented sidebar/board-ID shortcuts/New Board focus, tablet rail, mobile bottom navigation and native left drawer, appearance Settings, validated versioned owner/device-local preferences and local Inter assets extracted from the supplied prototype. Existing auth, QueryClient, server APIs and planning logic retained. No subsequent ticket or deployment started.
- Typecheck, lint and production build pass. Build reports bundle-size and dependency `use client` directive warnings. Targeted capture/completion and Daily List browser regressions pass at 390/1280 (4 tests). Initial mobile regressions exposed duplicate accessible navigation during drawer activation; fixed with pre-paint modal activation and explicit inert/ARIA-hidden background. Mobile sign-out regression now opens More.
- Validation still in progress: full final regression and implement-skill two-axis code review. New Playwright shell/preference/focus tests await confirmation of the public browser seam requested under the TDD skill. In-app Browser setup returned “No browser is available”; runtime discovery returned no browsers, so interactive visual checks/screenshots are not yet verified. Do not interpret this ticket as accepted until remaining evidence is recorded.
