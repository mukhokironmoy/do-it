# Do It

Ticket 01 supports a private Daily Tasks landing page and ordinary task capture in Regular Lists.

## Local setup

Use Node 24 and run `npm ci`. For local Supabase, install Docker and the Supabase CLI, start Docker, then run `supabase start` from this directory. The CLI applies versioned SQL to a new database. Use `supabase migration up --local` for subsequent migrations.

For a fresh hosted test project, disable new user signups and anonymous sign-ins in Auth, expose only public through the Data API and apply the migration in supabase/migrations via SQL Editor. The checked-in config applies to local development only.

In Supabase Studio, create one confirmed email/password user under Authentication. Copy its UUID and run this once as administrator in SQL Editor.

```sql
insert into private.owner (id) values ('REPLACE_WITH_AUTH_USER_UUID');
```

The singleton constraint prevents a second owner. Other Auth users have no workspace access. Keep private out of the exposed schemas. Use a dedicated project with no unrelated public tables.

If a local test owner already exists, identify its email in SQL Editor with `select email from auth.users join private.owner using (id);` and set a new password in Studio for that test user. Keep the email provider enabled for password login while disabling global registration.

Create an ignored `.env.local` using the API URL and publishable key from Supabase.

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Never put a secret, service role key or database password in Vite configuration. Run `npm run dev` and open the printed localhost URL. Use HTTPS for remote access. If workspace loading fails, check the owner UUID and migrations. Retry unconfirmed saves unchanged to reuse their IDs. Drafts are tab-local and cleared on explicit sign-out.

## Verification

Run `npx playwright install chromium` once after installing or upgrading Playwright. Run `npm run typecheck`, `npm run lint`, `npm run build` and `npm test`. Playwright uses its bundled Chromium by default. Set BROWSER_CHANNEL to msedge only for Edge-specific testing.

The default suite needs no credentials. It applies migrations to isolated PGlite PostgreSQL databases and exercises the SQL RPCs as anonymous, owner and foreign roles. Browser tests emulate Auth and the HTTP transport, forwarding RPCs to PostgreSQL and dropping one committed response.

To exercise real Auth and PostgREST, use a disposable provisioned project in .env.local and set LIVE=1, TEST_EMAIL and TEST_PASSWORD in the shell before running `npm test`. The browser workflows create persistent records. The lost-response simulation runs only in the offline suite.
