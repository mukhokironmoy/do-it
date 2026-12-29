import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";
import { openOverview, closeOverview } from "./browser-actions";
import { owner } from "./database";
import { mkdirSync } from "node:fs";

test.beforeEach(() =>
  test.skip(!!process.env.LIVE, "Uses isolated migrated test database"),
);
test.setTimeout(60_000);

test("a lost restore response retries the same request and preserves its assignment without refilling", async ({
  page,
}) => {
  const f = await rotationFixture(["A"], [1, 0]);
  try {
    const initial = await f.call({ action: "ensure" });
    const assignment = initial.plan!.assignments[0];
    await f.change({ action: "remove", task_id: assignment.task_id });
    await connectBrowser(page, f.db);
    let dropped = false;
    const requests: Record<string, unknown>[] = [];
    await page.route(
      "http://127.0.0.1:54321/rest/v1/rpc/planner",
      async (route) => {
        const input = route.request().postDataJSON().input;
        if (input.action !== "move") return route.fallback();
        requests.push(input);
        if (!dropped) {
          dropped = true;
          await f.call(input);
          return route.abort();
        }
        return route.fallback();
      },
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await openOverview(page);
    await page.getByRole("button", { name: "Restore A1", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Restore A1",
      exact: true,
    });
    await dialog
      .getByLabel("Destination Block", { exact: true })
      .selectOption(f.blocks[1].id);
    await dialog
      .getByRole("button", { name: "Restore to Block", exact: true })
      .click();
    await expect(dialog.getByRole("alert")).toContainText("Save unconfirmed");
    await expect(
      dialog.getByLabel("Destination Block", { exact: true }),
    ).toHaveValue(f.blocks[1].id);
    await dialog
      .getByRole("button", { name: "Retry planner save", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page
        .getByRole("dialog", { name: "Daily Overview", exact: true })
        .getByLabel("Planner save status", { exact: true }),
    ).toHaveText("Plan saved.");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual(requests[1]);
    await closeOverview(page);
    await page.reload();
    await expect(
      page
        .getByRole("region", { name: "Block 1", exact: true })
        .getByRole("button", { name: "A1", exact: true }),
    ).toBeVisible();
    const saved = await f.call({ action: "read" });
    expect(saved.plan!.assignments).toHaveLength(1);
    expect(saved.plan!.assignments[0]).toMatchObject({
      id: assignment.id,
      original_sequence: assignment.original_sequence,
      charged_block: assignment.charged_block,
      capacity_block: assignment.capacity_block,
    });
  } finally {
    await f.db.close();
  }
});

for (const width of [390, 1280])
  test(`populated plan and overview scroll independently and retain main position at ${width}`, async ({
    page,
  }) => {
    const f = await rotationFixture(["A"], [1, 0]);
    try {
      await f.call({ action: "ensure" });
      for (let index = 0; index < 12; index++) {
        const work = await f.capture(
          "ordinary",
          `Manual work ${index} with a longer title that must wrap clearly`,
          f.lists[0],
        );
        await f.change({
          action: "add",
          task_id: work,
          block_id: f.blocks[0].id,
        });
        const dated = await f.capture(
          "ordinary",
          `Dated commitment ${index}`,
          f.lists[0],
        );
        await f.db.rpc(
          owner,
          {
            action: "edit",
            id: dated,
            revision: 0,
            title: `Dated commitment ${index}`,
            description: "",
            priority: 0,
            checklist: [],
            labels: [],
            deadline: "2026-12-21",
            request_id: crypto.randomUUID(),
          },
          "change_task",
        );
      }
      await page.setViewportSize({ width, height: 844 });
      await connectBrowser(page, f.db);
      await page.goto("/");
      await page.getByLabel("Email").fill("owner@example.org");
      await page.getByLabel("Password").fill("password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByLabel("Block plan progress")).toHaveText(
        "0 / 13 completed",
      );
      const blockWidth = (await page
        .getByRole("region", { name: "Block 0", exact: true })
        .boundingBox())!.width;
      const availableWidth = (await page
        .locator(".daily-plan-scroll")
        .boundingBox())!.width;
      expect(Math.abs(blockWidth - availableWidth)).toBeLessThanOrEqual(5);
      const manual = page
        .getByRole("region", { name: "Block 0", exact: true })
        .locator("li")
        .filter({
          has: page.getByRole("button", {
            name: "Manual work 0 with a longer title that must wrap clearly",
            exact: true,
          }),
        });
      const titleBox = (await manual.locator(".task-title").boundingBox())!;
      const dragBox = (await manual
        .getByRole("button", {
          name: "Drag Manual work 0 with a longer title that must wrap clearly",
          exact: true,
        })
        .boundingBox())!;
      expect(
        titleBox.x + titleBox.width <= dragBox.x ||
          dragBox.x + dragBox.width <= titleBox.x ||
          titleBox.y + titleBox.height <= dragBox.y ||
          dragBox.y + dragBox.height <= titleBox.y,
      ).toBe(true);
      await page.locator(".daily-plan-scroll").evaluate((e) => {
        e.scrollTop = 200;
      });
      expect(
        await page.locator(".daily-plan-scroll").evaluate((e) => e.scrollTop),
      ).toBe(200);
      await openOverview(page);
      const scroller =
        width === 390
          ? page.getByRole("dialog", { name: "Daily Overview", exact: true })
          : page.locator(".overview-scroll");
      await scroller.evaluate((e) => {
        e.scrollTop = 140;
      });
      expect(await scroller.evaluate((e) => e.scrollTop)).toBe(140);
      mkdirSync(".scratch/release-1-uiux/evidence/ticket-03", {
        recursive: true,
      });
      await page.screenshot({
        path: `.scratch/release-1-uiux/evidence/ticket-03/${width}-populated-overview.png`,
      });
      await closeOverview(page);
      expect(
        await page.locator(".daily-plan-scroll").evaluate((e) => e.scrollTop),
      ).toBe(200);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    } finally {
      await f.db.close();
    }
  });
