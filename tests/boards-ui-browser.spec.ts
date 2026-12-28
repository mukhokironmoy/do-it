import { expect, test } from "@playwright/test";
import { database, owner } from "./database";
import { connectBrowser } from "./browser-transport";
import type { TaskDetails } from "../src/api";

for (const width of [390, 820, 1280, 1440])
  test(`board capture, resizing and themes at ${width}`, async ({
    page,
  }, testInfo) => {
    const db = await database();
    try {
      await db.setDate("2026-12-28");
      const longTask = crypto.randomUUID();
      const longTitle =
        "A long task title that wraps onto several lines without hiding the menu or completion control";
      const board = crypto.randomUUID(),
        list = crypto.randomUUID();
      await db.rpc(owner, {
        request_id: board,
        item_kind: "board",
        parent: null,
        title: "Work",
      });
      await db.rpc(owner, {
        request_id: list,
        item_kind: "regular",
        parent: board,
        title: "Inbox",
      });
      for (let index = 0; index < 18; index++)
        await db.rpc(owner, {
          request_id: index === 0 ? longTask : crypto.randomUUID(),
          item_kind: "ordinary",
          parent: list,
          title: index === 0 ? longTitle : `Task ${index}`,
        });
      const details = (await db.rpc(
        owner,
        { id: longTask },
        "task_details",
      )) as TaskDetails;
      await db.rpc(
        owner,
        {
          ...details,
          action: "edit",
          request_id: crypto.randomUUID(),
          description: "Detailed notes stay in the editor.",
          priority: 2,
          labels: [{ name: "Research and implementation", color: "#8270b8" }],
          checklist: [
            { id: crypto.randomUUID(), title: "Read outline", checked: false },
          ],
          deadline: "2026-12-30",
          due_time: "17:00",
          scheduled_date: "2026-12-29",
          scheduled_start: "09:00",
          scheduled_end: "10:00",
        },
        "change_task",
      );
      const second = crypto.randomUUID();
      await db.rpc(owner, {
        request_id: second,
        item_kind: "regular",
        parent: board,
        title: "Reference notes and research with a long List name",
      });
      for (let index = 0; index < 18; index++)
        await db.rpc(owner, {
          request_id: crypto.randomUUID(),
          item_kind: "ordinary",
          parent: second,
          title: `Reference ${index}`,
        });
      for (let index = 0; index < 7; index++)
        await db.rpc(owner, {
          request_id: crypto.randomUUID(),
          item_kind: "board",
          parent: null,
          title: `Another responsibility ${index}`,
        });
      await connectBrowser(page, db);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("/boards");
      await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
      await page.getByLabel("Password", { exact: true }).fill("test-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const top = page.getByLabel("Task at top of Inbox", { exact: true });
      const bottom = page.getByLabel("Task in Inbox", { exact: true });
      await top.fill("Top capture");
      await top.press("Enter");
      await expect(top).toHaveValue("");
      await bottom.fill("Bottom capture");
      await bottom.press("Enter");
      await expect(bottom).toHaveValue("");
      const queue = page.locator("section[aria-labelledby]").first();
      await expect(queue.locator("li").last()).toContainText("Bottom capture");
      await expect(queue.locator("li").nth(18)).toContainText("Top capture");
      await top.fill("Cancelled");
      await top.press("Escape");
      await expect(top).toHaveValue("");
      const resize = page.getByRole("slider", { name: "Width of Inbox" });
      await resize.focus();
      await resize.press("End");
      await expect(queue).toHaveCSS("width", "480px");
      await page.reload();
      await expect(queue).toHaveCSS("width", "480px");
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width);
      const scrollers = page.locator(".list-scroll");
      await scrollers.first().evaluate((element) => {
        element.scrollTop = 250;
      });
      expect(
        await scrollers.first().evaluate((element) => element.scrollTop),
      ).toBeGreaterThan(0);
      expect(
        await scrollers.nth(1).evaluate((element) => element.scrollTop),
      ).toBe(0);
      await page.screenshot({
        path: testInfo.outputPath("boards-resized.png"),
      });
      await resize.focus();
      await resize.press("Home");
      for (let step = 0; step < 6; step++) await resize.press("ArrowRight");
      for (const theme of ["light", "dark"]) {
        await page.evaluate((theme) => {
          document.documentElement.dataset.theme = theme;
        }, theme);
        await scrollers.first().evaluate((element) => {
          element.scrollTop = 0;
        });
        await page.locator(".queue-workspace").evaluate((element) => {
          element.scrollLeft = 0;
        });
        await page.screenshot({
          path: testInfo.outputPath(`boards-${theme}.png`),
        });
        await expect(
          page.getByLabel("Has description", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText("Priority 2", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText("Research and implementation", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText("Detailed notes stay in the editor.", { exact: true }),
        ).toHaveCount(0);
        const menuTrigger = page.getByRole("button", {
          name: "Task actions for " + longTitle,
          exact: true,
        });
        await menuTrigger.focus();
        await menuTrigger.press("Enter");
        const menu = page.getByRole("dialog", {
          name: "Task actions for " + longTitle,
          exact: true,
        });
        await expect(
          menu.getByRole("button", { name: "Edit task", exact: true }),
        ).toBeFocused();
        await page.keyboard.press("End");
        await page.keyboard.press("Home");
        await expect(
          menu.getByRole("button", { name: "Edit task", exact: true }),
        ).toBeFocused();
        const bounds = (await menu.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        await page.screenshot({
          path: testInfo.outputPath(`menu-${theme}.png`),
        });
        await menu
          .getByRole("button", { name: "Edit task", exact: true })
          .click();
        const dialog = page.getByRole("dialog", { name: "Task details" });
        await expect(dialog).toBeVisible();
        if (width === 390) {
          const rect = (await dialog.boundingBox())!;
          expect(rect.width).toBe(width);
          expect(rect.y).toBe(0);
        }
        await page.screenshot({
          path: testInfo.outputPath(`editor-${theme}.png`),
        });
        await dialog
          .getByRole("button", { name: "Close", exact: true })
          .click();
      }
    } finally {
      await db.close();
    }
  });
