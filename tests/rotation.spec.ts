import { test, expect } from "@playwright/test";
import { database, owner } from "./database";
import type { PlannerState } from "../src/planner";
import { rotationFixture } from "./rotation-fixture";
import type { RotationSnapshot } from "../supabase/functions/_shared/horizontal";

test("automatic allocation continues across Blocks and survives reopening without refill", async () => {
  const db = await database();
  try {
    const call = (input: Record<string, unknown>) =>
      db.rpc(owner, input, "planner") as Promise<PlannerState>;
    const change = async (input: Record<string, unknown>) =>
      call({
        ...input,
        revision: (await call({ action: "read" })).revision,
        request_id: crypto.randomUUID(),
      });
    const capture = async (
      kind: string,
      title: string,
      parent: string | null = null,
    ) => {
      const id = crypto.randomUUID();
      await db.rpc(owner, { request_id: id, item_kind: kind, title, parent });
      return id;
    };
    const board = await capture("board", "Work");
    const lists: string[] = [];
    const category = crypto.randomUUID();
    await change({ action: "category", id: category, title: "Work" });
    for (const prefix of ["I", "P", "C", "S"]) {
      const list = await capture("regular", prefix, board);
      lists.push(list);
      await change({ action: "map", list_id: list, category });
      for (const number of [1, 2, 3])
        await capture("ordinary", prefix + number, list);
    }
    const template = crypto.randomUUID();
    await change({
      action: "template",
      id: template,
      title: "Day",
      blocks: ["Morning", "Evening"].map((name) => ({
        id: crypto.randomUUID(),
        name,
        category,
        n: 3,
        list_order: lists,
        excluded: [],
        start: "",
        end: "",
      })),
    });
    await change({ action: "override", template_id: template });
    const state = await call({ action: "ensure" });
    expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
      "I1",
      "P1",
      "C1",
      "S1",
      "I2",
      "P2",
    ]);
    const first = state.plan!.assignments[0];
    await db.rpc(
      owner,
      {
        action: "complete",
        id: first.task_id,
        revision: first.task.revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    const reopened = await call({ action: "ensure" });
    expect(reopened.plan!.assignments.map((a) => a.id)).toEqual(
      state.plan!.assignments.map((a) => a.id),
    );
    expect(
      reopened.plan!.assignments.filter((a) => !a.task.completion),
    ).toHaveLength(5);
  } finally {
    await db.close();
  }
});

for (const viaUndo of [false, true]) {
  for (const [completed, expected] of [
    [[], ["A1", "B1", "C1"]],
    [["A1"], ["B1", "C1", "A2"]],
    [
      ["A1", "C1"],
      ["B1", "C2", "A2"],
    ],
    [
      ["A1", "B1"],
      ["C1", "A2", "B2"],
    ],
    [
      ["A1", "B1", "C1"],
      ["A2", "B2", "C2"],
    ],
  ] as [string[], string[]][]) {
    test(`next day after ${completed.join(",") || "none"}${viaUndo ? " with same-day Undo" : ""}`, async () => {
      const f = await rotationFixture();
      try {
        const today = await f.call({ action: "ensure" });
        for (const assignment of [...today.plan!.assignments].reverse()) {
          if (viaUndo || completed.includes(assignment.task.title)) {
            const completion = await f.complete(assignment.task_id);
            if (!completed.includes(assignment.task.title))
              await f.undo(assignment.task_id, completion);
          }
        }
        await f.db.setDate("2026-12-22");
        expect(
          (await f.call({ action: "ensure" })).plan!.assignments.map(
            (a) => a.task.title,
          ),
        ).toEqual(expected);
      } finally {
        await f.db.close();
      }
    });
  }
}

test("all six completions resume C2 S2 across templates sharing a category", async () => {
  const f = await rotationFixture(["I", "P", "C", "S"], [3, 3]);
  try {
    const today = await f.call({ action: "ensure" });
    for (const a of [...today.plan!.assignments].reverse())
      await f.complete(a.task_id);
    const template = crypto.randomUUID();
    await f.change({
      action: "template",
      id: template,
      title: "Alternate",
      blocks: [{ ...f.blocks[0], id: crypto.randomUUID(), n: 2 }],
    });
    await f.change({
      action: "override",
      date: "2026-12-22",
      template_id: template,
    });
    await f.db.setDate("2026-12-22");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["C2", "S2"]);
  } finally {
    await f.db.close();
  }
});

test("manual extras, direct completions and display moves preserve the automatic starting position", async () => {
  const f = await rotationFixture();
  try {
    const today = await f.call({ action: "ensure" });
    const a = today.plan!.assignments[0];
    await f.change({
      action: "move",
      task_id: a.task_id,
      block_id: f.blocks[0].id,
    });
    const extra = await f.capture("ordinary", "Extra", f.lists[2]);
    await f.change({ action: "add", task_id: extra, block_id: f.blocks[0].id });
    await f.complete(extra);
    const direct = await f.capture("ordinary", "Direct", f.lists[1]);
    await f.complete(direct);
    const saved = await f.call({ action: "ensure" });
    expect(
      saved.plan!.assignments.find((item) => item.task_id === a.task_id),
    ).toMatchObject({
      origin: "automatic",
      original_sequence: 0,
      charged_block: f.blocks[0].id,
    });
    expect(
      saved.plan!.assignments.some((item) => item.task_id === direct),
    ).toBe(false);
    await f.db.setDate("2026-12-22");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (item) => item.task.title,
      ),
    ).toEqual(["A1", "B1", "C1"]);
  } finally {
    await f.db.close();
  }
});

test("empty, unmapped and excluded Lists are skipped and blank days suppress allocation", async () => {
  const f = await rotationFixture();
  try {
    const empty = await f.capture("regular", "Empty", f.board);
    await f.change({ action: "map", list_id: empty, category: f.category });
    await f.change({ action: "map", list_id: f.lists[0], category: null });
    await f.change({
      action: "template",
      id: f.template,
      title: "Sparse",
      blocks: [
        {
          ...f.blocks[0],
          n: 20,
          list_order: [empty, ...f.lists],
          excluded: [f.lists[1]],
        },
      ],
    });
    const first = await f.call({ action: "ensure" });
    expect(first.plan!.assignments.map((a) => a.task.title)).toEqual([
      "C1",
      "C2",
      "C3",
    ]);
    await f.change({
      action: "override",
      date: "2026-12-22",
      template_id: null,
    });
    await f.db.setDate("2026-12-22");
    expect((await f.call({ action: "ensure" })).plan!.assignments).toEqual([]);
    await f.change({ action: "edit_day", blocks: [{ ...f.blocks[0], n: 20 }] });
    expect((await f.call({ action: "ensure" })).plan!.assignments).toEqual([]);
  } finally {
    await f.db.close();
  }
});

for (const width of [390, 1280]) {
  test(`automatic checklist persists and completion never refills at ${width}px`, async ({
    page,
  }) => {
    test.skip(!!process.env.LIVE, "Uses isolated migrated database");
    const f = await rotationFixture();
    try {
      await page.setViewportSize({ width, height: 850 });
      await page.route("http://127.0.0.1:54321/**", async (route) => {
        const req = route.request();
        const name = new URL(req.url()).pathname.split("/").pop()!;
        if (name === "token")
          return route.fulfill({
            json: {
              access_token: "test",
              refresh_token: "refresh",
              expires_in: 3600,
              token_type: "bearer",
              user: { id: owner },
            },
          });
        try {
          const json = await f.db.rpc(
            req.headers().authorization === "Bearer test" ? owner : null,
            name === "workspace" ? undefined : req.postDataJSON().input,
            name === "workspace" ? undefined : name,
          );
          await route.fulfill({ json });
        } catch (error) {
          await route.fulfill({
            status: 400,
            json: { message: String(error) },
          });
        }
      });
      await page.goto("/");
      await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
      await page.getByLabel("Password", { exact: true }).fill("test-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const titles = page.locator("section[aria-label='Block 0'] li");
      await expect(titles).toHaveCount(3);
      await expect(titles).toContainText(["A1", "B1", "C1"]);
      await page.reload();
      await expect(titles).toContainText(["A1", "B1", "C1"]);
      await page
        .getByRole("button", { name: "Complete A1", exact: true })
        .click();
      await expect(titles).toHaveCount(2);
      await page.reload();
      await expect(titles).toHaveCount(2);
      await expect(titles).toContainText(["B1", "C1"]);
      await page
        .getByRole("button", { name: "Synchronize", exact: true })
        .click();
      await expect(titles).toHaveCount(2);
      expect((await f.call({ action: "read" })).plan!.assignments).toHaveLength(
        3,
      );
    } finally {
      await f.db.close();
    }
  });
}

test("stale calculations retry after a concurrent queue completion without partial allocations", async () => {
  const f = await rotationFixture();
  try {
    const items = (await f.db.rpc(owner)) as { id: string; title: string }[];
    f.db.beforePlanningCommit(async () => {
      await f.complete(items.find((i) => i.title === "A1")!.id);
    });
    const first = await f.call({ action: "ensure" });
    const [second, third] = await Promise.all([
      f.call({ action: "ensure" }),
      f.call({ action: "ensure" }),
    ]);
    expect(first.plan!.id).toBe(second.plan!.id);
    expect(first.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A2",
      "B1",
      "C1",
    ]);
    expect(second.plan!.assignments.map((a) => a.id)).toEqual(
      first.plan!.assignments.map((a) => a.id),
    );
    expect(third.plan!.assignments.map((a) => a.id)).toEqual(
      first.plan!.assignments.map((a) => a.id),
    );
  } finally {
    await f.db.close();
  }
});

test("planning commit is restricted to the server and failed batches roll back atomically", async () => {
  const f = await rotationFixture();
  try {
    // Interrupt after the snapshot, as with a dropped Edge Function invocation.
    f.db.beforePlanningCommit(async () => {
      throw new Error("Disconnected");
    });
    await expect(f.call({ action: "ensure" })).rejects.toThrow("Disconnected");
    const snapshot = (await f.db.rotation({
      action: "snapshot",
    })) as RotationSnapshot;
    await expect(
      f.db.rotation({ action: "snapshot" }, owner, "authenticated"),
    ).rejects.toThrow("permission denied");
    await expect(
      f.db.rotation({ action: "snapshot" }, owner, "anon"),
    ).rejects.toThrow("permission denied");
    const selection = {
      task_id: snapshot.tasks[0].id,
      source_list: f.lists[0],
      category: f.category,
      charged_block: f.blocks[0].id,
      original_sequence: 0,
    };
    await expect(
      f.db.rotation({
        action: "commit",
        revision: snapshot.revision,
        selections: [selection, selection],
      }),
    ).rejects.toThrow();
    expect((await f.call({ action: "read" })).plan!.assignments).toEqual([]);
    const saved = await f.call({ action: "ensure" });
    expect(saved.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A1",
      "B1",
      "C1",
    ]);
    await f.db.rotation({
      action: "commit",
      revision: snapshot.revision,
      selections: [selection],
    });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.map((a) => a.id),
    ).toEqual(saved.plan!.assignments.map((a) => a.id));
  } finally {
    await f.db.close();
  }
});
