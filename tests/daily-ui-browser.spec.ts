import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";
import {
  addExisting,
  planAction,
  openOverview,
  closeOverview,
} from "./browser-actions";
import { owner } from "./database";
import type { Item, TaskDetails } from "../src/api";
import { mkdirSync } from "node:fs";

test.beforeEach(() =>
  test.skip(!!process.env.LIVE, "Uses isolated migrated test database"),
);
test.setTimeout(60_000);

test("Daily Tasks uses saved progress, an independent overview and explicit dated Plan", async ({
  page,
}) => {
  const f = await rotationFixture(["Queue"], [1, 0]);
  try {
    await f.call({ action: "ensure" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "0 / 1 completed",
    );
    await expect(
      page.getByRole("complementary", { name: "Daily Overview" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Plan for 2026-12-21" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    await dialog
      .getByRole("button", { name: "Apply Changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.locator(".daily-page > [aria-label='Planner save status']"),
    ).toHaveText("Plan saved.");
  } finally {
    await f.db.close();
  }
});

for (const width of [390, 1280])
  test(`List-first placement, postpone and restore retain saved identity at ${width}`, async ({
    page,
  }) => {
    const f = await rotationFixture(["A"], [1, 0]);
    try {
      const original = await f.call({ action: "ensure" });
      const a1 = original.plan!.assignments[0];
      const queue = ((await f.db.rpc(owner)) as Item[])
        .filter((i) => i.parent_id === f.lists[0])
        .map((i) => i.id);
      await page.setViewportSize({ width, height: 844 });
      await connectBrowser(page, f.db);
      await page.goto("/");
      await page.getByLabel("Email").fill("owner@example.org");
      await page.getByLabel("Password").fill("password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await addExisting(page, "Block 0", "Work / A", "A3");
      await expect(page.getByLabel("Block plan progress")).toHaveText(
        "0 / 2 completed",
      );
      await planAction(page, "A3", "Move A3 up");
      await planAction(page, "A1", "Postpone A1 until Tomorrow");
      await expect(page.getByLabel("Block plan progress")).toHaveText(
        "0 / 1 completed",
      );
      await openOverview(page);
      const postponed = page.locator(".postponed");
      mkdirSync(".scratch/release-1-uiux/evidence/ticket-03", {
        recursive: true,
      });
      await page.screenshot({
        path: `.scratch/release-1-uiux/evidence/ticket-03/${width}-postponed.png`,
      });
      await postponed.getByRole("button", { name: "A1", exact: true }).click();
      const details = page.getByRole("dialog", {
        name: "Task details",
        exact: true,
      });
      await expect(details.getByLabel("Title", { exact: true })).toHaveValue(
        "A1",
      );
      await page.screenshot({
        path: `.scratch/release-1-uiux/evidence/ticket-03/${width}-postponed-editor.png`,
      });
      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
      if (width === 390)
        await expect(
          page.getByRole("dialog", { name: "Daily Overview", exact: true }),
        ).toBeVisible();
      await postponed
        .getByRole("button", { name: "Restore A1", exact: true })
        .click();
      await page
        .getByLabel("Destination Block", { exact: true })
        .selectOption(f.blocks[1].id);
      await page
        .getByRole("button", { name: "Restore to Block", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Restore A1", exact: true }),
      ).toHaveCount(0);
      await closeOverview(page);
      for (let i = 0; i < 2; i++) {
        await page
          .getByRole("button", { name: "Refresh", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "Refresh", exact: true }),
        ).toBeEnabled();
      }
      await page.reload();
      await expect(
        page
          .getByRole("region", { name: "Block 1", exact: true })
          .getByRole("button", { name: "A1", exact: true }),
      ).toBeVisible();
      const saved = await f.call({ action: "read" });
      expect(saved.plan!.assignments).toHaveLength(2);
      expect(saved.plan!.assignments.find((a) => a.id === a1.id)).toMatchObject(
        {
          task_id: a1.task_id,
          original_sequence: a1.original_sequence,
          charged_block: a1.charged_block,
          capacity_block: a1.capacity_block,
          block_id: f.blocks[1].id,
        },
      );
      expect(
        ((await f.db.rpc(owner)) as Item[])
          .filter((i) => i.parent_id === f.lists[0])
          .map((i) => i.id),
      ).toEqual(queue);
      await page
        .getByRole("button", { name: "Complete A3", exact: true })
        .click();
      await expect(page.getByLabel("Block plan progress")).toHaveText(
        "1 / 2 completed",
      );
      await expect(
        page.getByRole("button", { name: "A3", exact: true }),
      ).toBeHidden();
      await page.getByText("Completed (1)", { exact: true }).click();
      await expect(
        page.getByRole("button", { name: "A3", exact: true }),
      ).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("button", { name: "A3", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Next date", exact: true })
        .click();
      await expect(
        page.getByText("No saved Daily Plan.", { exact: false }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Block 0", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "A1", exact: true }),
      ).toHaveCount(0);
      expect(
        (await f.call({ action: "read", date: "2026-12-22" })).plan,
      ).toBeNull();
      await page.getByRole("button", { name: "Today", exact: true }).click();
      await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
        "2026-12-21",
      );
    } finally {
      await f.db.close();
    }
  });

test("Block progress excludes skips, postponement and dual-date schedule precedence, while including manual extras and effective completion", async ({
  page,
}) => {
  const f = await rotationFixture(["A", "Daily"], [2]);
  try {
    await f.db.rpc(
      owner,
      {
        action: "daily_list",
        id: f.lists[1],
        revision: 0,
        list_type: "daily",
        allowance: 1,
        boundary: "wrap",
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const tasks = (await f.db.rpc(owner)) as TaskDetails[];
    const mandatory = tasks.find((t) => t.title === "Daily1")!;
    await f.db.rpc(
      owner,
      {
        action: "recurrence",
        id: mandatory.id,
        revision: mandatory.revision,
        recurrence: "mandatory",
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    await f.call({ action: "ensure" });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "0 / 3 completed",
    );
    await expect(
      page.getByText("Automatic target N: 2", { exact: false }),
    ).toBeVisible();
    await addExisting(page, "Block 0", "Work / A", "A3");
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "0 / 4 completed",
    );
    await planAction(page, "Daily1", "Skip Daily1 today");
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "0 / 3 completed",
    );
    await planAction(page, "A1", "Postpone A1 until Tomorrow");
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "0 / 2 completed",
    );
    await page
      .getByRole("button", { name: "Complete Daily2", exact: true })
      .click();
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "1 / 2 completed",
    );
    const a3 = (await f.db.rpc(
      owner,
      { id: tasks.find((t) => t.title === "A3")!.id },
      "task_details",
    )) as TaskDetails;
    await f.db.rpc(
      owner,
      {
        action: "edit",
        id: a3.id,
        revision: a3.revision,
        title: a3.title,
        description: a3.description,
        priority: 0,
        checklist: [],
        labels: [],
        deadline: "2026-12-21",
        due_time: "18:00",
        scheduled_date: "2026-12-21",
        scheduled_start: "10:00",
        scheduled_end: "11:00",
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    await page
      .getByRole("button", { name: "Synchronize", exact: true })
      .click();
    await expect(page.getByLabel("Block plan progress")).toHaveText(
      "1 / 1 completed",
    );
    await expect(
      page.getByRole("button", { name: "A3", exact: true }),
    ).toHaveCount(1);
    await expect(
      page
        .getByRole("group", { name: "Schedule for Today", exact: true })
        .getByRole("button", { name: "A3", exact: true }),
    ).toBeVisible();
  } finally {
    await f.db.close();
  }
});

for (const width of [390, 820, 1280, 1440])
  test(`Daily layouts, overview preferences and real application visuals at ${width}`, async ({
    page,
  }) => {
    const f = await rotationFixture(["A", "B"], [2, 1]);
    try {
      await f.call({ action: "ensure" });
      await page.setViewportSize({ width, height: width < 1024 ? 844 : 900 });
      await connectBrowser(page, f.db);
      await page.goto("/");
      await page.getByLabel("Email").fill("owner@example.org");
      await page.getByLabel("Password").fill("password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const block = page.getByRole("region", { name: "Block 0", exact: true });
      await expect(block).toBeVisible();
      if (width >= 768)
        await page
          .getByRole("button", { name: "Columns", exact: true })
          .click();
      if (width >= 1024) {
        const resize = page.getByRole("separator", {
          name: "Resize overview",
          exact: true,
        });
        await resize.focus();
        await page.keyboard.press("End");
        await expect(resize).toHaveAttribute("aria-valuenow", "480");
        await page.keyboard.press("Home");
        await expect(resize).toHaveAttribute("aria-valuenow", "260");
        await page.keyboard.press("ArrowLeft");
        const edge = (await resize.boundingBox())!;
        await page.mouse.move(edge.x + edge.width / 2, edge.y + 20);
        await page.mouse.down();
        await page.mouse.move(edge.x + edge.width / 2 - 20, edge.y + 20, {
          steps: 5,
        });
        await page.mouse.up();
        await expect(resize).toHaveAttribute("aria-valuenow", "300");
        await resize.focus();
        await page.keyboard.press("ArrowRight");
        await page
          .getByRole("button", { name: "Collapse overview", exact: true })
          .click();
        await page.reload();
        await expect(
          page.getByRole("complementary", { name: "Daily Overview" }),
        ).toHaveCount(0);
        await page.getByRole("button", { name: /^Overview ·/ }).click();
        await expect(resize).toHaveAttribute("aria-valuenow", "280");
      } else {
        const scroll = await page
          .locator(".daily-plan-scroll")
          .evaluate((e) => e.scrollTop);
        await openOverview(page);
        await expect(
          page.getByRole("dialog", { name: "Daily Overview", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("dialog", { name: "Navigation", exact: true }),
        ).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("button", { name: /^Overview ·/ }),
        ).toBeFocused();
        expect(
          await page.locator(".daily-plan-scroll").evaluate((e) => e.scrollTop),
        ).toBe(scroll);
      }
      const evidence = ".scratch/release-1-uiux/evidence/ticket-03";
      mkdirSync(evidence, { recursive: true });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          ({ theme, owner }) => {
            const key = "do-it:preferences:v1:" + owner;
            localStorage.setItem(
              key,
              JSON.stringify({
                ...JSON.parse(localStorage.getItem(key) ?? "{}"),
                version: 1,
                theme,
              }),
            );
          },
          { theme, owner },
        );
        await page.reload();
        await expect(block).toBeVisible();
        await page.screenshot({
          path: `${evidence}/${width}-${theme}-daily.png`,
        });
        await openOverview(page);
        await page.screenshot({
          path: `${evidence}/${width}-${theme}-overview.png`,
        });
        await closeOverview(page);
        await page.getByRole("button", { name: "Plan", exact: true }).click();
        await page.screenshot({
          path: `${evidence}/${width}-${theme}-plan.png`,
        });
        await page
          .getByRole("dialog", { name: "Plan for 2026-12-21", exact: true })
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await page
          .getByLabel("Template for this date")
          .selectOption("__manage");
        await page.screenshot({
          path: `${evidence}/${width}-${theme}-templates.png`,
        });
        await page
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width >= 768)
        await expect(
          page.getByRole("button", { name: "Columns", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");
      await block.getByRole("button", { name: /^Block 0 [−+]$/ }).click();
      await page.reload();
      await expect(
        page.getByRole("button", { name: "A1", exact: true }),
      ).toBeHidden();
    } finally {
      await f.db.close();
    }
  });

test("dated N edits, Block removal and explicit-source capture preserve source Tasks and template snapshots", async ({
  page,
}) => {
  const f = await rotationFixture(["A"], [1, 0]);
  try {
    const original = await f.call({ action: "ensure" });
    const assignment = original.plan!.assignments[0];
    const originalItems = (await f.db.rpc(owner)) as Item[];
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const openPlan = () =>
      page.getByRole("button", { name: "Plan", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Plan for 2026-12-21",
      exact: true,
    });
    await openPlan();
    await dialog
      .getByLabel("Automatic workload target (N)", { exact: true })
      .first()
      .fill("0");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await f.call({ action: "read" })).plan).toEqual(original.plan);
    await openPlan();
    await dialog
      .getByLabel("Automatic workload target (N)", { exact: true })
      .first()
      .fill("0");
    await dialog
      .getByRole("button", { name: "Apply Changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "A1", exact: true }),
    ).toBeVisible();
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Refresh", exact: true }),
      ).toBeEnabled();
    }
    const lowered = await f.call({ action: "read" });
    expect(lowered.plan!.assignments).toHaveLength(1);
    expect(lowered.plan!.assignments[0]).toMatchObject({
      id: assignment.id,
      charged_block: assignment.charged_block,
      original_sequence: assignment.original_sequence,
    });
    expect(lowered.plan!.snapshot.blocks[0].n).toBe(0);
    expect(lowered.templates).toEqual(original.templates);
    await openPlan();
    page.once("dialog", (d) => d.dismiss());
    await dialog
      .getByRole("button", { name: "Remove Block", exact: true })
      .first()
      .click();
    await expect(dialog.getByLabel("Block name", { exact: true })).toHaveCount(
      2,
    );
    page.once("dialog", (d) => d.accept());
    await dialog
      .getByRole("button", { name: "Remove Block", exact: true })
      .first()
      .click();
    await dialog
      .getByRole("button", { name: "Add Block", exact: true })
      .click();
    await expect(
      dialog
        .getByLabel("Automatic workload target (N)", { exact: true })
        .last(),
    ).toHaveValue("0");
    await dialog
      .getByLabel("Block name", { exact: true })
      .last()
      .fill("Extra Block");
    await dialog
      .getByLabel("Block category", { exact: true })
      .last()
      .selectOption(f.category);
    await dialog
      .getByRole("button", { name: "Apply Changes", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    expect(((await f.db.rpc(owner)) as Item[]).map((i) => i.id)).toEqual(
      originalItems.map((i) => i.id),
    );
    expect(
      (await f.call({ action: "read" })).plan!.assignments.some(
        (a) => a.id === assignment.id,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Add Task to Extra Block", exact: true })
      .click();
    const add = page.getByRole("dialog", {
      name: "Add Task to Extra Block",
      exact: true,
    });
    await expect(
      add.getByRole("button", { name: "Create New Task", exact: true }),
    ).toHaveCount(0);
    await add
      .getByLabel("Source List", { exact: true })
      .selectOption(f.lists[0]);
    await add
      .getByRole("button", { name: "Create New Task", exact: true })
      .click();
    await add
      .getByLabel("New task title", { exact: true })
      .fill("Captured for this Block");
    await add.getByLabel("New task title", { exact: true }).press("Enter");
    await expect(
      add.getByLabel("Existing Task", { exact: true }),
    ).not.toHaveValue("");
    await add
      .getByRole("button", { name: "Add to Block", exact: true })
      .click();
    await expect(add).toHaveCount(0);
    await page.reload();
    await expect(
      page
        .getByRole("region", { name: "Extra Block", exact: true })
        .getByRole("button", { name: "Captured for this Block", exact: true }),
    ).toBeVisible();
    const created = ((await f.db.rpc(owner)) as Item[]).find(
      (i) => i.title === "Captured for this Block",
    )!;
    expect(created.parent_id).toBe(f.lists[0]);
    await page
      .getByRole("region", { name: "Extra Block", exact: true })
      .getByRole("link", { name: "A", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "A", exact: true }),
    ).toBeFocused();
  } finally {
    await f.db.close();
  }
});

test("pointer reordering and cross-Block drop preserve automatic sequence and support cancellation", async ({
  page,
}) => {
  const f = await rotationFixture(["A", "B"], [2, 1]);
  try {
    const original = await f.call({ action: "ensure" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const first = page.getByRole("region", { name: "Block 0", exact: true });
    const handle = page.getByRole("button", { name: "Drag B1", exact: true });
    await handle.focus();
    const start = (await handle.boundingBox())!;
    const target = (await first.locator("li").first().boundingBox())!;
    await page.mouse.move(
      start.x + start.width / 2,
      start.y + start.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(target.x + 20, target.y + 20, { steps: 8 });
    await page.mouse.up();
    await expect(first.locator("li")).toContainText(["B1", "A1"]);
    const before = await f.call({ action: "read" });
    await handle.focus();
    const secondStart = (await handle.boundingBox())!;
    const destination = page
      .getByRole("region", { name: "Block 1", exact: true })
      .locator(".block-add");
    const end = (await destination.boundingBox())!;
    await page.mouse.move(secondStart.x + 4, secondStart.y + 4);
    await page.mouse.down();
    await page.mouse.move(end.x + 20, end.y + 10, { steps: 8 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect((await f.call({ action: "read" })).plan).toEqual(before.plan);
    await page.mouse.move(secondStart.x + 4, secondStart.y + 4);
    await page.mouse.down();
    await page.mouse.move(end.x + 20, end.y + 10, { steps: 8 });
    await page.mouse.up();
    await expect(first.locator("li")).toHaveCount(1);
    await page.reload();
    const saved = await f.call({ action: "read" });
    const b1 = original.plan!.assignments.find((a) => a.task.title === "B1")!;
    expect(saved.plan!.assignments.find((a) => a.id === b1.id)).toMatchObject({
      block_id: f.blocks[1].id,
      charged_block: b1.charged_block,
      original_sequence: b1.original_sequence,
    });
  } finally {
    await f.db.close();
  }
});

test("Postpone dialog distinguishes next/specific Block movement from tomorrow and cancels without mutation", async ({
  page,
}) => {
  const f = await rotationFixture(["A"], [1, 0, 0]);
  try {
    const original = await f.call({ action: "ensure" });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await planAction(page, "A1", "Postpone A1");
    const dialog = page.getByRole("dialog", {
      name: "Postpone A1",
      exact: true,
    });
    await expect(
      dialog.getByRole("button", {
        name: "Next compatible Block",
        exact: true,
      }),
    ).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await f.call({ action: "read" })).plan).toEqual(original.plan);
    await planAction(page, "A1", "Postpone A1");
    await dialog
      .getByRole("button", { name: "Next compatible Block", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Block 1", exact: true })
        .getByRole("button", { name: "A1", exact: true }),
    ).toBeVisible();
    await planAction(page, "A1", "Postpone A1");
    await dialog
      .getByLabel("Destination Block", { exact: true })
      .selectOption(f.blocks[2].id);
    await dialog
      .getByRole("button", { name: "Move to Block", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Block 2", exact: true })
        .getByRole("button", { name: "A1", exact: true }),
    ).toBeVisible();
    const saved = (await f.call({ action: "read" })).plan!.assignments[0];
    expect(saved).toMatchObject({
      id: original.plan!.assignments[0].id,
      charged_block: f.blocks[0].id,
      original_sequence: 0,
    });
  } finally {
    await f.db.close();
  }
});
