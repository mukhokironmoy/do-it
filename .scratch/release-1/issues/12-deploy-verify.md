# 12: Production deployment and live verification

**What to build:** Deploy the accepted private dashboard and verify personal use on laptop and phone.

**Blocked by:** 11, external [Release 1 UI/UX ticket 04](../../release-1-uiux/issues/04-uiux-acceptance.md)

Do not claim or begin deployment until the external UI/UX milestone is resolved and its acceptance evidence is recorded. Ticket 11 alone is no longer sufficient. See the [UI/UX effort map](../../release-1-uiux/map.md).

**Status:** ready-for-agent

- [ ] Document owner provisioning, configuration, migrations, deployment, scheduled rollover, recovery and troubleshooting without recording secrets.
- [ ] Configure hosted Supabase within personal free-tier limits, apply migrations and provision the owner with registration restricted. Configure trusted Cron and verify fallback generation.
- [ ] Deploy the production SPA to Cloudflare Pages. Verify protected route reloads, anonymous denial and absence of privileged credentials in the delivered client.
- [ ] On laptop and phone verify sign-in, capture, template assignment, automatic allocation, completion, Undo, postponement, refresh and persistence across sessions.
- [ ] Record the deployed address, actual checks, outstanding limitations and release verdict. Explicitly flag any unavailable device or unverified production step before declaring readiness.
