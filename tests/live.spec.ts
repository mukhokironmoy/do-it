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
