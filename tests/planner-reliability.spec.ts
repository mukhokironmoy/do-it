import { expect, test as base } from "@playwright/test";
import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import type { PlannerState } from "../src/planner";
import { rotationFixture } from "./rotation-fixture";

type Session = (input: Record<string, unknown>) => Promise<PlannerState>;
const test = base.extend<{ sessions: Session[] }>({
  // Playwright requires destructuring even when a fixture has no dependencies.
  // eslint-disable-next-line no-empty-pattern
  sessions: async ({}, use) => {
    if (!process.env.LIVE) {
      const f = await rotationFixture();
      try {
        await use([f.call, f.call]);
      } finally {
        await f.db.close();
      }
      return;
    }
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
      await use(
        clients.map((client) => async (input) => {
          const { data, error } = ["ensure", "refresh"].includes(
            String(input.action),
          )
            ? await client.functions.invoke("planner", { body: { input } })
            : await client.rpc("planner", { input });
          if (error instanceof FunctionsHttpError) {
            const body = await error.context.json();
            throw new Error(body.message ?? error.message);
          }
          if (error) throw error;
          return data as PlannerState;
        }),
      );
    } finally {
      await Promise.all(clients.map((c) => c.auth.signOut({ scope: "local" })));
    }
  },
});
test.setTimeout(process.env.LIVE ? 120_000 : 30_000);

function expectUniqueAssignments(state: PlannerState) {
  expect(state.plan).not.toBeNull();
  const assignments = state.plan!.assignments;
  expect(
    assignments.length,
    "Use the populated test day from Phases 8–10",
  ).toBeGreaterThan(0);
  expect(new Set(assignments.map((a) => a.id)).size).toBe(assignments.length);
  expect(
    new Set(
      assignments.map(
        (a) => `${a.task_id}:${a.task.occurrence_id ?? "ordinary"}`,
      ),
    ).size,
  ).toBe(assignments.length);
}

test("independent planner launches converge on one saved day without reallocating", async ({
  sessions,
}) => {
  const before = await sessions[0]({ action: "read" });
  const launched = await Promise.all(
    sessions.map((call) => call({ action: "ensure" })),
  );
  for (const state of launched) {
    expectUniqueAssignments(state);
    expect(state.plan!.local_date).toBe(state.today);
    expect(state.plan).toEqual(launched[0].plan);
    if (before.plan?.local_date === state.today)
      expect(state.plan).toEqual(before.plan);
  }
  for (const call of sessions)
    expect((await call({ action: "read" })).plan).toEqual(launched[0].plan);
});

test("concurrent Refresh retries preserve the saved plan and reuse their receipt", async ({
  sessions,
}) => {
  const current = await sessions[0]({ action: "ensure" });
  // Reconcile genuine vacancies first so preserving the resulting plan is an
  // expectation about idempotency, not an assumption about existing owner data.
  const stable = await sessions[0]({
    action: "refresh",
    revision: current.revision,
    request_id: crypto.randomUUID(),
  });
  // A single Refresh of the stable day is the observable reference for how
  // much the opaque revision advances; don't couple this test to SQL counters.
  const single = await sessions[0]({
    action: "refresh",
    revision: stable.revision,
    request_id: crypto.randomUUID(),
  });
  expect(single.plan).toEqual(stable.plan);
  const singleAdvance = single.revision - stable.revision;
  const input = {
    action: "refresh",
    revision: single.revision,
    request_id: crypto.randomUUID(),
  };
  const refreshed = await Promise.all(sessions.map((call) => call(input)));
  for (const state of refreshed) {
    expectUniqueAssignments(state);
    expect(state.plan).toEqual(stable.plan);
    expect(state).toEqual(refreshed[0]);
    expect(state.revision - single.revision).toBe(singleAdvance);
  }
  const saved = await sessions[0]({ action: "read" });
  expect(saved).toEqual(refreshed[0]);
  // Treat an already committed response as lost and replay the exact request.
  const replay = await sessions[1](input);
  expect(replay).toEqual(refreshed[0]);
  expect(await sessions[0]({ action: "read" })).toEqual(saved);
});

test("competing Refresh edits reject a stale revision and recover from a fresh read", async ({
  sessions,
}) => {
  const current = await sessions[0]({ action: "ensure" });
  const inputs = sessions.map(() => ({
    action: "refresh",
    revision: current.revision,
    request_id: crypto.randomUUID(),
  }));
  const results = await Promise.allSettled(
    sessions.map((call, i) => call(inputs[i])),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  const rejected = results.findIndex((r) => r.status === "rejected");
  expect((results[rejected] as PromiseRejectedResult).reason.message).toMatch(
    /conflict/i,
  );
  const saved = await sessions[rejected]({ action: "read" });
  const recovered = await sessions[rejected]({
    ...inputs[rejected],
    revision: saved.revision,
    request_id: crypto.randomUUID(),
  });
  expectUniqueAssignments(recovered);
  expect(recovered.plan).toEqual(saved.plan);
});
