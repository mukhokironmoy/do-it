import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";

test("Supabase closes registration and restricts the workspace to its owner", async ({
  request,
}) => {
  test.skip(!process.env.LIVE, "Requires disposable Supabase project");
  const env = loadEnv("development", process.cwd());
  const url = env.VITE_SUPABASE_URL,
    key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const settings = await request.get(url + "/auth/v1/settings", {
    headers: { apikey: key },
  });
  expect(await settings.json()).toMatchObject({ disable_signup: true });
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  expect((await client.rpc("workspace")).error).toBeTruthy();
  const login = await client.auth.signInWithPassword({
    email: process.env.TEST_EMAIL!,
    password: process.env.TEST_PASSWORD!,
  });
  expect(login.error).toBeNull();
  try {
    const args = {
      request_id: crypto.randomUUID(),
      parent: null,
      item_kind: "board",
      title: "API test",
    };
    const first = await client.rpc("capture", args);
    expect(first.error).toBeNull();
    expect(first.data.id).toBe(args.request_id);
    expect((await client.rpc("capture", args)).data).toEqual(first.data);
    expect(
      (await client.rpc("workspace")).data.filter(
        (i: { id: string }) => i.id === args.request_id,
      ),
    ).toHaveLength(1);
  } finally {
    await client.auth.signOut({ scope: "local" });
  }
});

test("independent Supabase sessions serialize completion and exact Undo", async () => {
  test.skip(!process.env.LIVE, "Requires disposable Supabase project");
  const env = loadEnv("development", process.cwd());
  const clients = [0, 1].map(() =>
    createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
  try {
    for (const client of clients)
      expect(
        (
          await client.auth.signInWithPassword({
            email: process.env.TEST_EMAIL!,
            password: process.env.TEST_PASSWORD!,
          })
        ).error,
      ).toBeNull();
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    for (let i = 0; i < 3; i++)
      expect(
        (
          await clients[0].rpc("capture", {
            request_id: ids[i],
            item_kind: ["board", "regular", "ordinary"][i],
            parent: ids[i - 1] ?? null,
            title: ["Completion API", "Inbox", "Race"][i],
          })
        ).error,
      ).toBeNull();
    const details = await clients[0].rpc("task_details", {
      input: { id: ids[2] },
    });
    expect(details.error).toBeNull();
    const input = {
      id: ids[2],
      request_id: crypto.randomUUID(),
      revision: details.data.revision,
      action: "complete",
    };
    const race = await Promise.all(
      clients.map((client, i) =>
        client.rpc("change_task", {
          input: {
            ...input,
            request_id: i === 0 ? input.request_id : crypto.randomUUID(),
          },
        }),
      ),
    );
    expect(race.filter((r) => !r.error)).toHaveLength(1);
    expect(race.filter((r) => r.error)).toHaveLength(1);
    const completed = await clients[0].rpc("task_details", {
      input: { id: ids[2] },
    });
    const undo = {
      id: ids[2],
      request_id: crypto.randomUUID(),
      action: "undo",
      completion_id: completed.data.completion.id,
    };
    const reversals = await Promise.all(
      clients.map((c) => c.rpc("change_task", { input: undo })),
    );
    expect(reversals.every((r) => !r.error)).toBe(true);
    expect(reversals[0].data).toEqual(reversals[1].data);
    const next = {
      ...input,
      revision: reversals[0].data.revision,
      request_id: crypto.randomUUID(),
    };
    const retries = await Promise.all(
      clients.map((c) => c.rpc("change_task", { input: next })),
    );
    expect(retries.every((r) => !r.error)).toBe(true);
    expect(retries[0].data).toEqual(retries[1].data);
    expect(
      (
        await clients[0].rpc("change_task", {
          input: { ...undo, request_id: crypto.randomUUID() },
        })
      ).error,
    ).toBeTruthy();
  } finally {
    for (const client of clients) await client.auth.signOut({ scope: "local" });
  }
});
