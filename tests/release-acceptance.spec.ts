import { expect, test, type Page } from "@playwright/test";
import { connectBrowser } from "./browser-transport";
import { rotationFixture } from "./rotation-fixture";
import { owner } from "./database";
import { planAction } from "./browser-actions";
import type { TaskDetails } from "../src/api";

test("A14 retains two dated completions and the reusable mandatory definition", async () => {
  const f = await rotationFixture(["Routine"], [0]);
  try {
    await f.db.rpc(
      owner,
      {
        id: f.lists[0],
        action: "daily_list",
        list_type: "daily",
        allowance: 0,
        boundary: "wrap",
        revision: 0,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const task = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.title === "Routine1",
    )!;
    await f.db.rpc(
      owner,
      {
        id: task.id,
        action: "recurrence",
        recurrence: "mandatory",
        revision: task.revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    const occurrences: string[] = [];
    const completions: string[] = [];
    for (const date of ["2026-12-21", "2026-12-22"]) {
      await f.db.setDate(date);
      const state = await f.call({ action: "ensure" });
      const assigned = state.plan!.assignments.find(
        (a) => a.task_id === task.id,
      )!;
      occurrences.push(assigned.task.occurrence_id!);
      completions.push(await f.complete(task.id));
    }
    expect(new Set(occurrences).size).toBe(2);
    expect(new Set(completions).size).toBe(2);
    for (const [index, date] of ["2026-12-21", "2026-12-22"].entries()) {
      const saved = await f.call({ action: "read", date });
      expect(
        saved.plan!.assignments.find((a) => a.task_id === task.id)!.task,
      ).toMatchObject({
        occurrence_id: occurrences[index],
        completion: {
          id: completions[index],
          local_date: date,
          type: "mandatory",
        },
      });
    }
    await f.db.setDate("2026-12-23");
    const fresh = (await f.call({ action: "ensure" })).plan!.assignments.find(
      (a) => a.task_id === task.id,
    )!.task;
    expect(fresh).toMatchObject({
      id: task.id,
      title: "Routine1",
      completion: null,
    });
    expect(occurrences).not.toContain(fresh.occurrence_id);
  } finally {
    await f.db.close();
  }
});

for (const width of [390, 1280]) {
  test(`independent browser sessions synchronize on focus and reconnect without reallocating at ${width}px`, async ({
    browser,
  }) => {
    test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
    // Finish before the dashboard's first 30-second periodic synchronization,
    // so only focus/reconnect can update the second session in this test.
    test.setTimeout(25_000);
    const f = await rotationFixture();
    const contexts = await Promise.all(
      [0, 1].map(() =>
        browser.newContext({
          viewport: { width, height: 850 },
          hasTouch: width === 390,
        }),
      ),
    );
    try {
      const pages = await Promise.all(contexts.map((c) => c.newPage()));
      const activate = async (page: Page, name: string) => {
        const button = page.getByRole("button", { name, exact: true });
        await expect(button).toBeEnabled();
        if (width === 390) await button.tap();
        else {
          await button.focus();
          await page.keyboard.press("Enter");
        }
      };
      const entries = (page: Page) =>
        page
          .getByRole("region", { name: "Block 0", exact: true })
          .locator(":scope > ul.plan-rows > li");
      for (const page of pages) {
        await connectBrowser(page, f.db);
        await page.goto("http://127.0.0.1:5175/");
        await page
          .getByLabel("Email", { exact: true })
          .fill("owner@example.org");
        await page
          .getByLabel("Password", { exact: true })
          .fill("test-password");
        await activate(page, "Sign in");
        await expect(entries(page)).toContainText(["A1", "B1", "C1"]);
      }
      const [first, second] = pages;
      // Deliver the same visibility events used when a background tab returns.
      await second.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "hidden",
        });
        document.dispatchEvent(
          new Event("visibilitychange", { bubbles: true }),
        );
      });
      await planAction(first, "C1", "Move C1 up");
      await expect(entries(first)).toContainText(["A1", "C1", "B1"]);
      await activate(first, "Complete A1");
      await expect(entries(first)).toHaveCount(2);
      await expect(entries(second)).toContainText(["A1", "B1", "C1"]);
      const completed = (await f.call({ action: "read" })).plan;
      await second.evaluate(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "visible",
        });
        document.dispatchEvent(
          new Event("visibilitychange", { bubbles: true }),
        );
      });
      await expect(entries(second)).toHaveCount(2);
      await expect(entries(second)).toContainText(["C1", "B1"]);
      expect((await f.call({ action: "read" })).plan).toEqual(completed);

      await contexts[1].setOffline(true);
      await activate(first, "Undo");
      await expect(entries(first)).toContainText(["A1", "C1", "B1"]);
      await expect(entries(second)).toHaveCount(2);
      const undone = (await f.call({ action: "read" })).plan;
      await contexts[1].setOffline(false);
      await expect(entries(second)).toHaveCount(3);
      await expect(entries(second)).toContainText(["A1", "C1", "B1"]);
      expect((await f.call({ action: "read" })).plan).toEqual(undone);
      await second.reload();
      await expect(entries(second)).toContainText(["A1", "C1", "B1"]);
      expect((await f.call({ action: "read" })).plan).toEqual(undone);
    } finally {
      await Promise.all(contexts.map((c) => c.close()));
      await f.db.close();
    }
  });
}
