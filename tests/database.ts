import { runPlanner } from "../supabase/functions/_shared/ensure-today";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { type RotationSnapshot } from "../supabase/functions/_shared/horizontal";
export const owner = crypto.randomUUID(),
  foreign = crypto.randomUUID();
export async function database() {
  const db = new PGlite();
  await db.exec(`create role authenticated; create role anon; create role service_role;
create schema auth; create table auth.users(id uuid primary key);
insert into auth.users values ('${owner}'),('${foreign}');
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into private.owner(id) values ('${owner}')`);
  const rpc = (
    user: string | null,
    args?: Record<string, unknown>,
    name?: string,
  ) =>
    db.transaction(async (tx) => {
      await tx.exec(
        user ? "set local role authenticated" : "set local role anon",
      );
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        user ?? "",
      ]);
      const result = name
        ? await tx.query(
            `select ${["task_details", "change_task", "organize", "planner", "manage_data"].includes(name) ? name : "change_task"}($1) as data`,
            [args],
          )
        : args
          ? await tx.query("select capture($1,$2,$3,$4) as data", [
              args.request_id,
              args.item_kind,
              args.parent,
              args.title,
            ])
          : await tx.query("select workspace() as data");
      return (result.rows[0] as { data: unknown }).data;
    });
  const rotation = (
    input: Record<string, unknown>,
    user: string = owner,
    role = "service_role",
  ) =>
    db.transaction(async (tx) => {
      if (!["service_role", "authenticated", "anon"].includes(role))
        throw new Error("Invalid test role");
      await tx.exec(`set local role ${role}`);
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        user,
      ]);
      return (
        await tx.query<{ data: unknown }>("select rotation($1,$2) as data", [
          user,
          input,
        ])
      ).rows[0].data;
    });
  let interleave: (() => Promise<void>) | undefined;
  const setTime = async (instant: string) => {
    // Test-only clock; production continues to use the database server clock.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(instant))
      throw new Error("Invalid test date");
    await db.exec(
      `create or replace function private.test_now() returns timestamptz language sql stable as $$ select '${instant}'::timestamptz $$`,
    );
    for (const row of (
      await db.query<{ definition: string }>(
        `select pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prokind='f' and (pg_get_functiondef(p.oid) ilike '%current_timestamp%' or pg_get_functiondef(p.oid) ilike '%clock_timestamp()%')`,
      )
    ).rows)
      await db.exec(
        row.definition.replaceAll(
          /current_timestamp|clock_timestamp\(\)/gi,
          "private.test_now()",
        ),
      );
  };
  return {
    close: () => db.close(),
    failDeletion: async (enabled: boolean) => {
      // Inject a storage failure after the deletion RPC has removed dependent
      // history, so API reads can verify the entire transaction rolled back.
      await db.exec(
        enabled
          ? `
        create function private.test_delete_failure() returns trigger language plpgsql as $$
        begin raise exception 'Injected storage failure'; end $$;
        create trigger test_delete_failure before delete on private.items
        for each row execute function private.test_delete_failure();
      `
          : `drop trigger test_delete_failure on private.items; drop function private.test_delete_failure();`,
      );
    },
    scheduled: async (role = "service_role") =>
      runPlanner(
        { action: "ensure" },
        (input) =>
          db.transaction(async (tx) => {
            if (!["service_role", "authenticated", "anon"].includes(role))
              throw new Error("Invalid role");
            await tx.exec(`set local role ${role}`);
            return (
              await tx.query<{ data: unknown }>(
                "select scheduled_planner($1) as data",
                [input],
              )
            ).rows[0].data;
          }),
        async () =>
          (await rotation({ action: "snapshot" })) as RotationSnapshot,
        async (revision, selections) =>
          (await rotation({
            action: "commit",
            revision,
            selections,
          })) as boolean,
      ),
    rotation,
    beforePlanningCommit: (callback: () => Promise<void>) => {
      interleave = callback;
    },
    setDate: (date: string) => setTime(date + "T06:00:00Z"),
    setTime,
    rpc: async (
      user: string | null,
      args?: Record<string, unknown>,
      name?: string,
    ) => {
      if (name !== "planner") return rpc(user, args, name);
      return runPlanner(
        args!,
        (input) => rpc(user, input, "planner"),
        async () =>
          (await rotation({ action: "snapshot" }, user!)) as RotationSnapshot,
        async (revision, selections) => {
          const callback = interleave;
          interleave = undefined;
          await callback?.();
          return (await rotation(
            { action: "commit", revision, selections },
            user!,
          )) as boolean;
        },
      );
    },
  };
}
