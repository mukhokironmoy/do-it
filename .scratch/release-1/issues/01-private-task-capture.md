# 01: Private application and basic task capture

**What to build:** Sign in to a private responsive workspace and capture ordinary Tasks in Boards and Regular Lists. Covers stories 1, 3, 4 and the foundation for 31–32.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Provision one owner with closed registration. Sign in, reload a protected route and sign out. Anonymous and foreign sessions cannot access owner records, including through nested references.
- [x] Daily Tasks opens by default with a useful empty state and accessible navigation to Boards on desktop and mobile.
- [x] Create and select multiple Boards and Regular Lists. Enter a title at the bottom of a List and see the new Task appended once after reload.
- [x] Apply versioned migrations to an empty test database. Enforce stable identities and ownership on the server and through database policies. Keep privileged credentials off the client.
- [x] Show loading and error states. Preserve unsaved input and retry a lost response without duplicate creation.
- [x] Document local setup. Run type checks, lint, build, authenticated API tests with a real test database and a browser sign-in and capture test.

## Comments

Typecheck, lint, production build and three tests passed with migrated PGlite and Edge at 390 and 1280 pixels. Auth and HTTP were simulated. Live owner provisioning, registration closure and end-to-end Supabase verification remain blocked by missing Docker or a disposable Supabase project. See README for setup.

2026-12-26 follow-up. Applied the migration to fresh local Supabase and provisioned one owner. Enabled email login while keeping global registration closed. Direct signup returned signup_disabled. Anonymous and foreign sessions were denied workspace reads and nested captures (401 and 403 respectively). All four tests passed with LIVE=1, including Chromium touch and desktop sign-in, protected reload, capture and sign-out. Offline tests cover lost responses.
