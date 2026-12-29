import { test, expect } from "@playwright/test";
import {
  addExisting,
  planAction,
  openOverview,
  closeOverview,
} from "./browser-actions";
import { rotationFixture } from "./rotation-fixture";

test("postponement and completion consume capacity through repeated refresh; manual extras preserve queue precedence", async () => {
  const f = await rotationFixture();
  try {
    const initial = (await f.call({ action: "ensure" })).plan!.assignments;
    await f.change({ action: "remove", task_id: initial[0].task_id });
    await f.complete(initial[1].task_id);
    for (let i = 0; i < 2; i++) {
      const state = await f.change({ action: "refresh" });
      expect(state.plan!.assignments).toHaveLength(3);
      expect(
        state
          .plan!.assignments.filter(
            (a) => a.disposition === "active" && !a.task.completion,
          )
          .map((a) => a.task.title),
      ).toEqual(["C1"]);
    }
    const items = (await f.db.rpc((await import("./database")).owner)) as {
      id: string;
      title: string;
    }[];
    await f.change({
      action: "add",
      task_id: items.find((t) => t.title === "A3")!.id,
      block_id: f.blocks[0].id,
    });
    await f.change({ action: "refresh" });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["A1", "B1", "C1", "A3"]);
    await f.db.setDate("2026-12-22");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["A1", "B2", "C1"]);
  } finally {
    await f.db.close();
  }
});

test("refresh fills only eligibility vacancies, keeps display edits and serializes duplicate requests", async () => {
  const f = await rotationFixture(["A", "B", "C"], [2, 1]);
  try {
    const initial = (await f.call({ action: "ensure" })).plan!.assignments;
    await f.change({
      action: "move",
      task_id: initial[0].task_id,
      block_id: f.blocks[1].id,
    });
    await f.change({ action: "map", list_id: f.lists[1], category: null });
    expect((await f.call({ action: "ensure" })).plan!.assignments).toHaveLength(
      3,
    );
    const input = {
      action: "refresh",
      revision: (await f.call({ action: "read" })).revision,
      request_id: crypto.randomUUID(),
    };
    const [one, two] = await Promise.all([f.call(input), f.call(input)]);
    expect(one.plan!.assignments.map((a) => a.id)).toEqual(
      two.plan!.assignments.map((a) => a.id),
    );
    expect(
      one
        .plan!.assignments.filter((a) => a.disposition === "active")
        .map((a) => a.task.title)
        .sort(),
    ).toEqual(["A1", "A2", "C1"]);
    expect(
      one.plan!.assignments.find((a) => a.task_id === initial[0].task_id),
    ).toMatchObject({
      charged_block: f.blocks[0].id,
      block_id: f.blocks[1].id,
      original_sequence: 0,
    });
    const again = await f.change({ action: "refresh" });
    expect(again.plan!.assignments).toEqual(one.plan!.assignments);
  } finally {
    await f.db.close();
  }
});

test("template replacement carries spent slots by category and preserves compatible manual order and completed history", async () => {
  const f = await rotationFixture(["A", "B", "C"], [2, 1]);
  try {
    const initial = (await f.call({ action: "ensure" })).plan!.assignments;
    await f.complete(initial[0].task_id);
    await f.change({ action: "remove", task_id: initial[1].task_id });
    const extra = await f.capture("ordinary", "Manual", f.lists[0]);
    await f.change({ action: "add", task_id: extra, block_id: f.blocks[1].id });
    const replacement = crypto.randomUUID();
    const blocks = [
      { ...f.blocks[0], id: crypto.randomUUID(), n: 1 },
      { ...f.blocks[1], n: 2 },
    ];
    await f.change({
      action: "template",
      id: replacement,
      title: "Replacement",
      blocks,
    });
    await f.change({ action: "override", template_id: replacement });
    const refreshed = await f.change({ action: "refresh" });
    expect(refreshed.plan!.assignments).toHaveLength(4);
    expect(
      refreshed.plan!.assignments.find((a) => a.task_id === extra),
    ).toMatchObject({ block_id: f.blocks[1].id, disposition: "active" });
    expect(
      refreshed.plan!.assignments.find((a) => a.task_id === initial[0].task_id),
    ).toMatchObject({
      block_id: f.blocks[0].id,
      charged_block: f.blocks[0].id,
      original_sequence: 0,
    });
    expect(
      refreshed.plan!.assignments.find((a) => a.task_id === initial[0].task_id)!
        .task.completion,
    ).toBeTruthy();
    await f.change({
      action: "template",
      id: replacement,
      title: "Excluded",
      blocks: blocks.map((b) => ({ ...b, excluded: [f.lists[0]] })),
    });
    await f.change({ action: "override", template_id: replacement });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.find(
        (a) => a.task_id === extra,
      ),
    ).toMatchObject({ block_id: null, disposition: "postponed" });
  } finally {
    await f.db.close();
  }
});

for (const mobile of [false, true]) {
  test(`postpone, refresh and manual movement persist after reload with ${mobile ? "touch" : "keyboard"}`, async ({
    browser,
  }) => {
    const f = await rotationFixture(["A", "B", "C"], [2, 1]);
    const context = await browser.newContext({
      viewport: { width: mobile ? 390 : 1280, height: 850 },
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const refreshPaths: string[] = [];
    const { owner } = await import("./database");
    try {
      await page.route("http://127.0.0.1:54321/**", async (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        const name = path.split("/").pop()!;
        if (
          name === "planner" &&
          req.postDataJSON()?.input?.action === "refresh"
        )
          refreshPaths.push(path);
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
          await route.fulfill({
            json: await f.db.rpc(
              req.headers().authorization === "Bearer test" ? owner : null,
              name === "workspace" ? undefined : req.postDataJSON().input,
              name === "workspace" ? undefined : name,
            ),
          });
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
      const activate = async (name: string) => {
        const button = page.getByRole("button", { name, exact: true });
        await expect(button).toBeEnabled();
        if (mobile) await button.tap();
        else {
          await button.focus();
          await page.keyboard.press("Enter");
        }
      };
      await planAction(page, "A1", "Postpone A1 until Tomorrow");
      await openOverview(page);
      await expect(page.locator(".postponed summary")).toBeVisible();
      await closeOverview(page);
      await activate("Refresh");
      await expect(
        page.getByRole("button", { name: "Refresh", exact: true }),
      ).toBeEnabled();
      await activate("Refresh");
      const first = page.getByRole("region", { name: "Block 0", exact: true });
      await expect(first.locator("li")).toHaveCount(1);
      await addExisting(page, "Block 0", "Work / A", "A3");
      await expect(first.locator("li")).toHaveCount(2);
      await planAction(page, "A3", "Move A3 up");
      await expect(first.locator("li")).toContainText(["A3", "B1"]);
      await planAction(page, "B1", "Move to another Block");
      await page
        .getByLabel("Destination Block", { exact: true })
        .selectOption(f.blocks[1].id);
      await activate("Move to Block");
      await expect(first.locator("li")).toHaveCount(1);
      await activate("Refresh");
      await page.reload();
      await expect(first.locator("li")).toContainText(["A3"]);
      await expect(
        page
          .getByRole("region", { name: "Block 1", exact: true })
          .locator("li"),
      ).toContainText(["C1", "B1"]);
      await openOverview(page);
      await expect(
        page
          .locator(".postponed")
          .getByRole("button", { name: "A1", exact: true }),
      ).toBeVisible();
      await closeOverview(page);
      await activate("Synchronize");
      await expect(first.locator("li")).toHaveCount(1);
      const saved = await f.call({ action: "read" });
      expect(saved.plan!.assignments).toHaveLength(4);
      expect(refreshPaths).toEqual(Array(3).fill("/functions/v1/planner"));
      expect(
        saved.plan!.assignments.find((a) => a.task.title === "B1"),
      ).toMatchObject({
        charged_block: f.blocks[0].id,
        block_id: f.blocks[1].id,
        original_sequence: 1,
      });
    } finally {
      await context.close();
      await f.db.close();
    }
  });
}

test("postponed lower queue entries resume ahead of backlog in source order on the next eligible day", async () => {
  const f = await rotationFixture(["A"], [0]);
  try {
    await f.call({ action: "ensure" });
    const { owner } = await import("./database");
    const items = (await f.db.rpc(owner)) as { id: string; title: string }[];
    for (const title of ["A3", "A2"]) {
      const task_id = items.find((t) => t.title === title)!.id;
      await f.change({ action: "add", task_id, block_id: f.blocks[0].id });
      await f.change({ action: "remove", task_id });
    }
    await f.change({
      action: "template",
      id: f.template,
      title: "Next",
      blocks: [{ ...f.blocks[0], n: 3 }],
    });
    await f.db.setDate("2026-12-22");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["A2", "A3", "A1"]);
  } finally {
    await f.db.close();
  }
});

test("manual extras exceed N without changing queues and optional times never move assignments", async () => {
  const f = await rotationFixture(["A"], [1, 0]);
  try {
    const { owner } = await import("./database");
    const initial = (await f.call({ action: "ensure" })).plan!.assignments[0];
    const items = (await f.db.rpc(owner)) as { id: string; title: string }[];
    for (const title of ["A2", "A3"])
      await f.change({
        action: "add",
        task_id: items.find((t) => t.title === title)!.id,
        block_id: f.blocks[0].id,
      });
    await f.change({
      action: "move",
      task_id: items.find((t) => t.title === "A3")!.id,
      block_id: f.blocks[0].id,
      before: initial.task_id,
    });
    await f.change({
      action: "edit_day",
      blocks: f.blocks.map((b) => ({ ...b, start: "00:01", end: "00:02" })),
    });
    const saved = await f.change({ action: "refresh" });
    expect(saved.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A3",
      "A1",
      "A2",
    ]);
    expect(
      saved.plan!.assignments.every((a) => a.block_id === f.blocks[0].id),
    ).toBe(true);
    expect(
      ((await f.db.rpc(owner)) as { title: string; parent_id: string }[])
        .filter((t) => t.parent_id === f.lists[0])
        .map((t) => t.title),
    ).toEqual(["A1", "A2", "A3"]);
  } finally {
    await f.db.close();
  }
});

test("board moves reconcile only on refresh and real unused capacity fills once", async () => {
  const f = await rotationFixture(["A"], [5]);
  try {
    const { owner } = await import("./database");
    const initial = (await f.call({ action: "ensure" })).plan!.assignments;
    const extra = await f.capture("ordinary", "A4", f.lists[0]);
    expect((await f.call({ action: "ensure" })).plan!.assignments).toHaveLength(
      3,
    );
    const unmapped = await f.capture("regular", "Backlog", f.board);
    const task = (await f.db.rpc(
      owner,
      { id: initial[0].task_id },
      "task_details",
    )) as { revision: number };
    await f.db.rpc(
      owner,
      {
        id: initial[0].task_id,
        revision: task.revision,
        parent: unmapped,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const saved = await f.change({ action: "refresh" });
    expect(
      saved.plan!.assignments.find((a) => a.task_id === initial[0].task_id),
    ).toMatchObject({ disposition: "postponed", source_list: f.lists[0] });
    expect(
      saved
        .plan!.assignments.filter((a) => a.disposition === "active")
        .map((a) => a.task.title),
    ).toEqual(["A2", "A3", "A4"]);
    expect(
      saved.plan!.assignments.find((a) => a.task_id === extra),
    ).toBeTruthy();
    expect((await f.change({ action: "refresh" })).plan!.assignments).toEqual(
      saved.plan!.assignments,
    );
  } finally {
    await f.db.close();
  }
});

test("refresh relocation consumes destination capacity while preserving original charge", async () => {
  const f = await rotationFixture(["A", "B"], [1, 1]);
  try {
    const initial = (await f.call({ action: "ensure" })).plan!.assignments;
    const category = crypto.randomUUID();
    await f.change({ action: "category", id: category, title: "Other" });
    await f.change({
      action: "edit_day",
      blocks: [
        f.blocks[0],
        { ...f.blocks[1], category, list_order: [f.lists[1]] },
      ],
    });
    await f.change({ action: "map", list_id: f.lists[1], category });
    const saved = await f.change({ action: "refresh" });
    expect(
      saved
        .plan!.assignments.filter((a) => a.disposition === "active")
        .map((a) => a.task.title),
    ).toEqual(["A1", "B1"]);
    expect(
      saved.plan!.assignments.find((a) => a.task.title === "B1"),
    ).toMatchObject({
      charged_block: initial[1].charged_block,
      original_sequence: 1,
      block_id: f.blocks[1].id,
    });
    expect((await f.change({ action: "refresh" })).plan!.assignments).toEqual(
      saved.plan!.assignments,
    );
  } finally {
    await f.db.close();
  }
});

test("postponements on separate dates retain relative source order", async () => {
  const f = await rotationFixture(["A"], [0]);
  try {
    const { owner } = await import("./database");
    await f.call({ action: "ensure" });
    const items = (await f.db.rpc(owner)) as { id: string; title: string }[];
    for (const [date, title] of [
      ["2026-12-21", "A3"],
      ["2026-12-22", "A2"],
    ]) {
      await f.db.setDate(date);
      await f.call({ action: "ensure" });
      const task_id = items.find((t) => t.title === title)!.id;
      await f.change({ action: "add", task_id, block_id: f.blocks[0].id });
      await f.change({ action: "remove", task_id });
    }
    await f.change({
      action: "template",
      id: f.template,
      title: "Next",
      blocks: [{ ...f.blocks[0], n: 3 }],
    });
    await f.db.setDate("2026-12-23");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["A2", "A3", "A1"]);
  } finally {
    await f.db.close();
  }
});
