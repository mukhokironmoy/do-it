# Ticket 01 browser evidence

Captured from the actual application using the repository's Chromium/Playwright harness and isolated migrated PostgreSQL database. Auth and HTTP transport are emulated by the existing harness; application operations use real SQL RPCs. No production data or credentials are used.

Reproduce from the repository root in PowerShell:

```powershell
$env:CAPTURE_UIUX='1'
npm.cmd test -- tests/shell-browser.spec.ts
```

Without `CAPTURE_UIUX`, screenshots are ordinary per-test artifacts under ignored `test-results/`. The opt-in capture writes these 42 evidence images. Images are observations, not pixel-golden assertions. See the [ticket](../../issues/01-design-system-shell.md) for command results and the [code review](review.md) for the Standards/Spec reports.

| Viewport | Light | Dark | Navigation variants |
| --- | --- | --- | --- |
| 1440×900 | [Today](1440-light-today.png), [Boards](1440-light-boards.png), [Settings](1440-light-settings.png) | [Today](1440-dark-today.png), [Boards](1440-dark-boards.png), [Settings](1440-dark-settings.png) | Collapsed sidebar: [light](1440-light-collapsed.png), [dark](1440-dark-collapsed.png) |
| 1280×800 | [Today](1280-light-today.png), [Boards](1280-light-boards.png), [Settings](1280-light-settings.png) | [Today](1280-dark-today.png), [Boards](1280-dark-boards.png), [Settings](1280-dark-settings.png) | Collapsed sidebar: [light](1280-light-collapsed.png), [dark](1280-dark-collapsed.png) |
| 820×1180 tablet | [Today](820-light-today.png), [Boards](820-light-boards.png), [Settings](820-light-settings.png) | [Today](820-dark-today.png), [Boards](820-dark-boards.png), [Settings](820-dark-settings.png) | Compact rail and drawer: [light](820-light-drawer.png), [dark](820-dark-drawer.png) |
| 390×844 phone | [Today](390-light-today.png), [Boards](390-light-boards.png), [Settings](390-light-settings.png) | [Today](390-dark-today.png), [Boards](390-dark-boards.png), [Settings](390-dark-settings.png) | Bottom navigation and drawer: [light](390-light-drawer.png), [dark](390-dark-drawer.png) |

Accent presets in Settings:

- Light: [blue](appearance-light-blue.png), [green](appearance-light-green.png), [purple](appearance-light-purple.png).
- Dark: [blue](appearance-dark-blue.png), [green](appearance-dark-green.png), [purple](appearance-dark-purple.png).

Existing Task details modal with dark surfaces: [1440](1440-dark-task-dialog.png), [1280](1280-dark-task-dialog.png), [tablet](820-dark-task-dialog.png), [phone](390-dark-task-dialog.png).

## Checks and visual observations

- All four viewports exercise both themes, real Board-ID shortcuts, direct-route reload, invalid/deleted-ID fallback, New Board focus, sign-out, active navigation and body horizontal/vertical overflow checks.
- Desktop collapse survives reload, remains usable by keyboard, and retains accessible navigation names. Tablet uses the 56px rail; phone has Today/Boards/More. Fourteen Boards and a long Board title exercise shortcut scrolling while Settings and sign-out stay reachable.
- Drawers support keyboard endpoints, focus return, Close, Escape and touch backdrop dismissal. Existing task/organization/deletion dialogs use the same focus containment helper; cancellation and deletion impact semantics remain intact.
- Appearance checks exercise six theme/accent combinations and reload, System OS changes, first rendered appearance-frame color, local Inter, visible focus, owner-key separation, malformed/future-version preferences, width clamping and unavailable preference storage. Measured normal text contrast for selected navigation, main surface text and muted copy is at least 4.5:1 in the tested combinations. This is a focused shell check, not a claim of a complete accessibility audit.
- Viewed representative full-resolution images across all four sizes and both themes, including Settings, populated Boards, empty saved Today, collapsed rail, mobile drawer and Task details. Shell borders, wrapping, surfaces, active states, typography and navigation remain readable. Boards intentionally scroll horizontally inside the workspace; lower page content scrolls inside the workspace.

## Page-specific work deliberately left for later tickets

The older page interiors are visible so this evidence does not imply that the full UI/UX milestone is complete:

- Ticket 02: repeated inline management controls, List sizing/independent scroll, both capture positions, shared task editor layout/autosave and mobile full-screen editor.
- Ticket 03: Daily Tasks/planner controls, plan layout and progress, independent overview and its mobile right drawer. The empty Today screenshots are real blank-day state with no template or mapped Lists, not a synthetic plan.

Connected interactive Browser remains unavailable. These captures and interactions use the owner-approved Playwright fallback. Hosted Supabase and physical-device verification remain separate release gates; no deployment occurred.
