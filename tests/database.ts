import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
export const owner = crypto.randomUUID(),
  foreign = crypto.randomUUID();
export async function database() {
  const db = new PGlite();
  await db.exec(`create role authenticated; create role anon;
create schema auth; create table auth.users(id uuid primary key);
insert into auth.users values ('${owner}'),('${foreign}');
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into private.owner(id) values ('${owner}')`);
  return {
    close: () => db.close(),
    rpc: (user: string | null, args?: Record<string, unknown>, name?: string) =>
      db.transaction(async (tx) => {
        await tx.exec(
          user ? "set local role authenticated" : "set local role anon",
        );
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          user ?? "",
        ]);
        const result = name
          ? await tx.query(
              `select ${["task_details", "change_task", "organize", "planner"].includes(name) ? name : "change_task"}($1) as data`,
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
      }),
  };
}
