# Do It

Supports automatic Horizontal and Vertical Rotation, Daily Lists, saved Daily Plans, reusable Day Templates, Deadlines and Scheduled Commitments, Task capture, reusable colored labels, checklists, completion and immediate Undo from Boards or Daily Tasks.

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

Task details use `task_details({input: {id}})` and mutations use `change_task({input: {id, request_id, action, ...}})`. Keep the same request UUID and payload when retrying an unconfirmed save. Edits and completion require the last saved revision; conflicts return the current Task in the error detail. The editor retains input and offers retry, reload, or an explicit revision update before saving that input again. Undo supplies the exact `completion_id`. Completed Tasks retain their definitions and checklist progress; reversal removes the completion from effective history. Direct Board completion creates no planner assignment.

The completion tests verify rollback, ownership, stale edits (including shared label colors), competing requests and request replay after renaming. PGlite serializes its connections, so independent Supabase sessions are still needed to validate actual database lock contention. The browser workflows cover desktop and touch, failed-save input retention, typing during conflict recovery, reusable labels, checklist blocking, completion, Undo and persistence after reload. A dropped completion response followed by focus synchronization still exposes retry and exact Undo. Use the live mode below to repeat those workflows against Supabase after applying all migrations.

To exercise real Auth and PostgREST, use a disposable provisioned project in .env.local and set LIVE=1, TEST_EMAIL and TEST_PASSWORD in the shell before running `npm test`. The browser workflows create persistent records. The lost-response simulation runs only in the offline suite.

## Templates and manual Daily Plans

Open Daily Tasks to save today's plan in the owner's timezone (initially Asia/Kolkata). Choose **Manage Templates** or **New Template** in the date's template selector to create categories, map Lists, and edit reusable templates with ordered Blocks, N and optional contextual times. Templates use Save/Cancel. Lists can also be mapped directly on Boards. Matching Lists contribute by default; the template editor can exclude them and change their order independently of Boards. Unmapping preserves Tasks and saved records.

Set weekday defaults or choose a template for a particular date. A date override takes precedence, including an explicit blank day. **Use weekday default** removes that override. Today's saved snapshot stays unchanged when a reusable template is edited or deleted; deleting a template clears its date and weekday references. **Plan → Apply Changes** changes today's snapshot; Cancel discards its draft. Blank days accept custom Blocks and eligible existing Tasks. Other days accept Tasks from compatible, included Lists. **Add Task to Block** selects a source List (with its Board), then eligible work and confirmation. New work is captured in an explicit source List before separate verified placement. Pointer handles and row menus reorder/move today's assignments. Manual additions may exceed N and never reorder the source queue. Replacing a day's template confirms impact, retaining completed facts and compatible manual work while incompatible work may be postponed.

The row's **Postpone** dialog distinguishes next/specific compatible Block movement from **Tomorrow**, which excludes work from the rest of today without refilling. Mandatory occurrences use **Skip today**. The overview shows real Schedule and Postponed rows; titles open the shared editor. Restore chooses a compatible Block today and moves the same pending ordinary/rotational assignment without a new charge. Skipped mandatory placement is rejected inside the existing planner transaction by migration `20261229001100_guard_skipped_placement.sql`; receipt replay, revision checks and occurrence state remain intact.

Vertical Blocks are the default, with optional desktop Columns. Layout, collapsed sections, overview width (260–480px) and desktop overview collapse are account/device-local presentation preferences. The desktop overview scrolls independently; compact/mobile widths use a separate right drawer. **Block plan progress** counts distinct saved active pending/effectively completed work with a current saved Block identity; skipped, postponed, missed and Schedule-precedence duplicates are excluded. Schedule pending count is separate. Zero eligible work is not presented as 100%. Future dates show template structure and dated work only; saved past planning remains read-only. Lowering N preserves current accounting and can leave existing work above N; date-only N=0 Blocks are not guaranteed manual-only.

`planner({input: {action: 'ensure', date?}})` opens today's single persisted plan; `read` returns saved state without allocation. Future dates expose template assignments without creating a plan; missing past dates remain missing. Mutations require a stable `request_id` and the returned planner `revision`. Retry the same payload after an unconfirmed save, or reload the revision to resolve a conflict. **Synchronize**, focus and reconnect refetch persisted state without rebuilding it. Both views use the same Task details, completion and exact Undo operations. Completion records link to an existing dated assignment when present and keep direct unallocated completions separate.

The planner API tests cover precedence, blank fallback, nested ownership checks, snapshots, exclusions, unmapping, template deletion, conflicting revisions, concurrent opens, assignment order and origin, and completion/Undo. Browser tests cover these workflows at 390px touch and 1280px desktop, including reload and retry after a committed response is lost. Dated schedules and rollover recovery remain with subsequent release tickets. Independent-session lock contention still requires live Supabase verification; PGlite serializes test transactions.

## Automatic allocation

Deploy the planner Edge Function after applying all migrations: `supabase functions deploy planner --no-verify-jwt`. The function verifies the access token with Auth itself (including publishable-key clients). For local development run `supabase functions serve planner --no-verify-jwt`. Supabase provides the function's server-only URL, anon key and service role key; never copy the service role key into the SPA configuration.

The application sends ensure and explicit refresh requests to this function. It first resolves the saved day through the authenticated planner RPC, then reads a consistent planning snapshot and runs the TypeScript selector on the server. The service-only `rotation` RPC atomically commits against the snapshot revision. Queue edits, completion, Undo and planner mutations invalidate stale calculations, which are retried from fresh state. The generated flag is saved even for an empty or blank day. A failed invocation before commit can safely be retried; a successful commit cannot be duplicated. The underlying planner RPC alone creates the dated snapshot without running selection.

Regular Lists take circular turns across compatible Blocks, skipping empty, unmapped and excluded Lists. Completion commits category progress across templates: the next day resumes from the earliest unfinished automatic assignment, or after the last selection if all completed. Original sequence, source List and charged Block survive display movement. Manual extras and direct unallocated completions do not advance rotation. Reload, synchronization and completion preserve the saved checklist and never refill capacity.

The rotation tests exercise all five partial-completion examples with controlled dates, equivalent immediate Undo paths, the six-assignment example, shared category progress, blank days, exhausted queues, manual/direct completions, stale retries, atomic rollback and server-only commit authorization. Browser tests verify saved automatic checklists and no refill after completion on mobile and desktop. The Edge Function deployment and independent live sessions require configured Supabase credentials; isolated tests execute the same planning orchestration and migrations through a local transport adapter.

## Postponement and refresh

**Postpone until Tomorrow** removes an ordinary assignment from active Blocks and shows its source below the checklist. It stays excluded today and regains queue precedence in source order on its next eligible day. Completion and postponement retain the original automatic slot. Manual extras may exceed N, and moving work preserves its original automatic charge and sequence. Optional Block times never trigger movement.

**Refresh** explicitly reconciles Board moves and lost eligibility, retains compatible placement and order, and fills genuine vacancies or unused capacity. Switching templates preserves completed history, carries automatic capacity across matching Blocks in category order and retains compatible manual work; incompatible work is postponed. The current capacity mapping is stored separately from the original charged Block. Synchronization alone never starts a refresh.

The refresh tests cover repeated and replayed concurrent API requests, consumed slots, source precedence, manual workload beyond N, Board moves, optional times and template replacement. Keyboard and touch browser workflows verify saved order, movement, exclusions and counts through reload. Live independent-session contention still needs configured Supabase credentials.

## Daily Lists

Use **Organize** on a List to choose Daily, its rotational allowance and its cycle boundary (Wrap by default, or Finish cycle). Task details choose Rotational or Mandatory daily. Moving between Daily Lists retains recurrence; moving to Regular requires confirmation. Ordinary Tasks moved into a Daily List become rotational.

Mandatory work appears once outside N in the first compatible Block, or in one fallback Dailies Block, including on blank days. **Skip today** leaves that occurrence incomplete through refresh; tomorrow starts fresh. Rotational work takes turns between eligible Daily Lists before Regular Lists, sharing each List's allowance across the day's Blocks. Postponed work consumes today's slot and retains queue precedence tomorrow. Blank days suppress automatic rotational work.

Each mandatory date and each rotational cycle has independent checklist progress. Unfinished rotations retain progress; fresh occurrences start unchecked. Selection never commits a cycle. Finish cycle stops at the boundary; Wrap can select next-cycle work early and retains its completion credit even if an earlier completion is undone. A definition is selected and completed at most once per local date. Completed definitions remain on Boards with a Completed today indicator.

Recurring completion and checklist edits supply the returned `occurrence_id` and `occurrence_date` as `date`, as well as the saved Task revision. Replay exactly the same request after an unconfirmed save. Direct Board completion resolves an occurrence without creating an assignment. Undo reverses the exact completion and preserves unrelated cycle credits. The Daily List API tests exercise these rules with controlled dates; desktop and touch browser tests verify configuration, Skip today, completion, Undo, confirmation cancellation and synchronized saved views. Independent live Supabase-session contention remains unverified without a configured project.

## Deadlines and Schedule for Today

Ordinary Task details accept a Deadline with optional due time, a Scheduled Commitment with date and complete start/end window, or both. Windows must end after they start. Clear the date to remove its times. Recurring definitions cannot carry these dates; converting dated work to Daily requires confirmation before dates are removed.

Dated work stays outside automatic allocation. Select it manually from Boards or a Block to work early, or complete it directly. Relevant dated work appears once in the collapsible schedule above mobile Blocks and beside desktop Blocks, using the shared checklist gate and immediate Undo. A relevant schedule entry takes precedence over a saved manual Block placement; changing its dates restores that placement when it no longer belongs in the schedule. Adding dates to pending automatic work releases its current placement and capacity without refilling automatically or deleting its assignment history. Detached work remains selectable from either view. Removing dates only restores an automatic charge when capacity remains; explicit manual placement stays outside N and does not advance Horizontal Rotation.

The schedule shows overlapping windows independently, timed entries chronologically, then date-only entries by descending priority, due date and stable identity. Only applicable times affect ordering. Overdue Deadlines stay visible until completion; a passed due time uses the owner's timezone. Unfinished past windows appear under Missed with their original window and any Deadline status. Missing a window alone does not make a Task overdue. Future date navigation previews dated work and template assignments without generating an ordinary plan.

API tests cover invalid windows, both date properties, local midnight and due-time boundaries, overlaps, deterministic ordering, early completion, exact Undo, date edits after Undo, manual placement restoration, request replay, conflicts and owner isolation. Browser tests cover desktop and touch layouts, collapse, checklist blocking, completion/Undo, Board agreement and future previews. Migrations are applied to fresh isolated PostgreSQL databases in these tests; live Supabase sessions still require provisioned credentials. Scheduled rollover remains in ticket 10.

## Safe data management

Use **Delete** beside a Board, List or Task to review its permanent deletion impact, including completed descendants, occurrences, assignments and Completion Records. Recurring Task deletion removes the entire definition; use **Undo** to reverse one completion. Cancel leaves the workspace intact. Confirmation removes the owned descendants and affected history atomically, cleans reusable template eligibility and removes derived schedule entries. Unrelated Tasks and history survive. Saved plan snapshots retain their original configuration; rotation derives from surviving assignments and completions. Explicit Refresh can fill freed capacity; synchronization alone does not refill it.

The authenticated `manage_data` RPC accepts `preview` with an item `id`. For `delete`, send that preview as `impact`, its `revision`, `confirmed: true` and a stable `request_id`. A changed revision or impact requires a new review. Retry an unconfirmed deletion with the identical payload to retrieve its original receipt. Receipts survive deletion so replay cannot recreate deleted work.

Moving dated ordinary work to a Daily List lists the exact Deadline and Scheduled Commitment being removed. Cancel preserves dates; confirm defaults to rotational recurrence. Moving to a Regular List warns before removing recurrence, while Daily-to-Daily moves preserve it. Compatible metadata and historical origin survive moves; explicit Refresh reconciles pending placement.

Deletion tests cover owner isolation, stale confirmation, retries, injected storage failure rollback, recurring history, descendant cascades, scheduling cleanup and freed capacity. Desktop and touch workflows exercise confirmation and cancellation for Task, List and Board deletion and both conversion warnings. Independent live Supabase lock contention still requires provisioned credentials.

## Midnight rollover and downtime recovery

Apply migration `20261227001000_rollover.sql` and redeploy the `planner` Edge Function. For scheduled execution, store `rollover_url` (the full `/functions/v1/planner` URL) and `rollover_service_key` (the project's legacy service role JWT) in Supabase Vault using the dashboard. Run `supabase/schedule-rollover.sql` as an administrator. It registers a named Supabase Cron job at 18:30 UTC, midnight in Asia/Kolkata; rerunning replaces the named schedule. Keep the service key in Vault and Edge secrets only. The scheduler accepts no owner identity from the caller; its database entry point is executable only by `service_role`.

Launch, date changes, Synchronize, focus/reconnect and the active dashboard's 30-second synchronization use the same ensure-today path as Cron. Synchronization saves only a missing current plan and never refills an existing day's workload. Browsing another date still recovers today, then returns the selected date. Past snapshots show unfinished, skipped, missed and completed assignments with editing disabled. Future dates preview template assignments and dated commitments without ordinary allocation.

Recovery creates missing mandatory occurrences from each definition's first applicable local date, expires unfinished past occurrences as missed and preserves explicit skips and completions. Leaving mandatory recurrence closes its applicable interval before conversion. Pending ordinary and rotational work remains eligible; postponed work regains source-queue precedence. No ordinary plans or rotation advances are fabricated for absent dates. Historical local dates remain stored facts.

To troubleshoot a missed midnight run, inspect `cron.job_run_details` and `net._http_response` in Supabase. Verify the Vault URL/key, deployed function and owner timezone. A failed job needs no manual backfill: open the application or retry the same trusted invocation. Never generate gap plans manually. If changing the owner's timezone, update the Cron UTC expression as well; existing local dates must remain unchanged. The default tests cover controlled midnight, gap recovery, retries, role rejection, launch/scheduler interleaving and desktop/touch date navigation. PGlite serializes transactions, so actual independent-session contention and the hosted Cron/Vault/HTTP integration still need a provisioned Supabase environment.
