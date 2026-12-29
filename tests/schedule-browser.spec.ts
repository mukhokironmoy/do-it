import {
  revealOrganization,
  addExisting,
  openOverview,
  closeOverview,
} from "./browser-actions";
import { connectBrowser } from "./browser-transport";
import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";

for (const width of [390, 1280]) {
  test.describe(`Schedule ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    test("edit dates, show overlaps once, complete and Undo with responsive placement", async ({
      page,
    }) => {
      test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
      const f = await rotationFixture(["A"], [2]);
      try {
        await page.setViewportSize({ width, height: 850 });
        await connectBrowser(page, f.db);
        const click = async (name: string) => {
          if (name.startsWith("Organize "))
            await revealOrganization(page, name.slice(9), width === 390);
          const button = page.getByRole("button", { name, exact: true });
          if (width === 390) await button.tap();
          else await button.click();
        };
        const navigate = async (name: string) => {
          await closeOverview(page);
          if (width === 390) await click("Menu");
          await page.getByRole("link", { name, exact: true }).click();
        };
        await page.goto("/");
        await page
          .getByLabel("Email", { exact: true })
          .fill("owner@example.org");
        await page
          .getByLabel("Password", { exact: true })
          .fill("test-password");
        await click("Sign in");
        await navigate("Boards");
        // Date-released assignments remain available for manual early selection.
        for (const title of ["A1", "A2"]) {
          await click(title);
          await page.getByLabel("Deadline", { exact: true }).fill("2026-12-23");

          await expect(page.getByRole("status")).toContainText("Saved");
          await click("Close");
        }
        await click("Organize A1");
        const early = page.getByLabel("Add A1 to today", { exact: true });
        await expect(early).toBeEnabled();
        await early.selectOption({ label: "Block 0" });
        await click("Cancel");
        await navigate("Daily Tasks");
        await addExisting(page, "Block 0", "Work / A", "A2");
        await expect(
          page
            .getByRole("region", { name: "Block 0", exact: true })
            .getByRole("button", { name: "A2", exact: true }),
        ).toBeVisible();
        await navigate("Boards");
        for (const [title, start, end] of [
          ["A1", "09:00", "11:00"],
          ["A2", "10:00", "12:00"],
        ]) {
          await click(title);
          await page
            .getByLabel("Scheduled date", { exact: true })
            .fill("2026-12-21");
          await page.getByLabel("Scheduled start", { exact: true }).fill(start);
          await page.getByLabel("Scheduled end", { exact: true }).fill(end);
          if (title === "A1") {
            await page
              .getByLabel("Deadline", { exact: true })
              .fill("2026-12-21");
            await page.getByLabel("Due time", { exact: true }).fill("18:00");
            await page
              .getByLabel("Checklist item", { exact: true })
              .fill("Prepare");
            await click("Add checklist item");
          }

          await expect(page.getByRole("status")).toContainText("Saved");
          await click("Close");
        }
        await click("A3");
        await page.getByLabel("Deadline", { exact: true }).fill("2026-12-21");

        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Close");
        await navigate("Daily Tasks");
        await openOverview(page);
        const schedule = page.getByRole("group", {
          name: "Schedule for Today",
        });
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(1);
        await expect(
          schedule.getByText("Before 18:00", { exact: false }),
        ).toBeVisible();
        await expect(
          schedule.getByRole("button", { name: "A2", exact: true }),
        ).toBeVisible();
        await expect(
          schedule.getByText("Due today", { exact: false }),
        ).toBeVisible();
        const block = page.getByRole("region", {
          name: "Block 0",
          exact: true,
        });
        const sb = (await schedule.boundingBox())!;
        if (width === 390)
          await expect(
            page.getByRole("dialog", { name: "Daily Overview", exact: true }),
          ).toBeVisible();
        else {
          const bb = (await block.boundingBox())!;
          expect(sb.x).toBeGreaterThan(bb.x + bb.width);
        }
        await schedule.locator("summary").click();
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toBeHidden();
        await schedule.locator("summary").click();
        await click("Complete A1");
        await expect(
          page.getByRole("dialog", { name: "Task details", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Complete Task", exact: true }),
        ).toBeDisabled();
        await page
          .getByRole("checkbox", { name: "Prepare", exact: true })
          .check();

        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Complete Task");
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(0);
        await closeOverview(page);
        await click("Undo");
        await openOverview(page);
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(1);
        await navigate("Boards");
        await click("A1");
        await expect(page.getByLabel("Deadline", { exact: true })).toHaveValue(
          "2026-12-21",
        );
        await expect(
          page.getByRole("checkbox", { name: "Prepare", exact: true }),
        ).toBeChecked();
        await click("Close");
        await navigate("Daily Tasks");
        await page.reload();
        await openOverview(page);
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(1);
        await closeOverview(page);
        await page.getByLabel("Date", { exact: true }).fill("2026-12-22");
        await expect(
          page.getByText("No saved Daily Plan.", { exact: false }),
        ).toBeVisible();
        await openOverview(page);
        await expect(
          schedule.getByRole("heading", { name: "Missed", exact: true }),
        ).toBeVisible();
        await expect(
          schedule.getByText("Overdue Deadline", { exact: true }),
        ).toHaveCount(2);
        await closeOverview(page);
        await expect(
          page.getByText("No saved Daily Plan.", { exact: false }),
        ).toBeVisible();
        await expect(
          page.getByLabel("Template for this date", { exact: true }),
        ).toHaveValue(f.template);
      } finally {
        await f.db.close();
      }
    });
  });
}
