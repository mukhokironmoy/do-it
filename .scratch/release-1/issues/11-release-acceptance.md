# 11: Cross-device reliability and Release 1 acceptance

**What to build:** Verify the integrated release candidate and resolve defects before deployment. Cover stories 1–32 with emphasis on 31–32.

**Blocked by:** 09, 10

**Status:** ready-for-agent

- [ ] Apply migrations to a clean database. Pass type checks, lint, production build, authenticated API tests and browser suites. Record commands and outcomes.
- [ ] Map evidence to A01–A14, A18–A19 and A23–A26 plus the five rotation examples. Limit A14 and A18 to Release 1 stored facts and cascades. Record deferred scenarios separately.
- [ ] Verify owner isolation, conflicting edits, transaction failure, lost responses, concurrent rollover, refresh and completion. Confirm a second session sees changes on focus or reconnect without reshuffling.
- [ ] Run the capture-to-checklist workflow at desktop and mobile sizes, including keyboard and touch alternatives, failed-save recovery, Undo, template changes, postponement and reload.
- [ ] Fix release-blocking defects, add regression coverage, rerun affected checks and record remaining limitations. Keep the release blocked if required checks fail.
