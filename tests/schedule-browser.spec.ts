import { test, expect } from "@playwright/test";
import { owner } from "./database";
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
          if (name === "logout") return route.fulfill({ status: 204 });
          try {
            const json = await f.db.rpc(
              req.headers().authorization === "Bearer test" ? owner : null,
              name === "workspace"
                ? undefined
                : name === "capture"
                  ? req.postDataJSON()
                  : req.postDataJSON().input,
              name === "workspace" || name === "capture" ? undefined : name,
            );
            await route.fulfill({ json });
          } catch (error) {
            await route.fulfill({
              status: 400,
              json: { message: String(error) },
            });
          }
        });
        const click = async (name: string) => {
          const button = page.getByRole("button", { name, exact: true });
          if (width === 390) await button.tap();
          else await button.click();
        };
        const navigate = async (name: string) => {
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
          await click("Save details");
          await expect(page.getByRole("status")).toContainText("Saved");
          await click("Close");
        }
        const early = page.getByLabel("Add A1 to today", { exact: true });
        await expect(early).toBeEnabled();
        await early.selectOption({ label: "Block 0" });
        await navigate("Daily Tasks");
        await page
          .getByRole("combobox", {
            name: "Add existing Task to Block 0",
            exact: true,
          })
          .selectOption({ label: "A2 — A" });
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
          await click("Save details");
          await expect(page.getByRole("status")).toContainText("Saved");
          await click("Close");
        }
        await click("A3");
        await page.getByLabel("Deadline", { exact: true }).fill("2026-12-21");
        await click("Save details");
        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Close");
        await navigate("Daily Tasks");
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
        const bb = (await block.boundingBox())!;
        if (width === 390) expect(sb.y + sb.height).toBeLessThanOrEqual(bb.y);
        else expect(sb.x).toBeGreaterThan(bb.x + bb.width);
        await schedule.locator("summary").click();
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toBeHidden();
        await schedule.locator("summary").click();
        await click("Complete A1");
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Complete Task", exact: true }),
        ).toBeDisabled();
        await page
          .getByRole("checkbox", { name: "Prepare", exact: true })
          .check();
        await click("Save details");
        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Complete Task");
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(0);
        await click("Undo");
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
        await expect(
          schedule.getByRole("button", { name: "A1", exact: true }),
        ).toHaveCount(1);
        await page.getByLabel("Date", { exact: true }).fill("2026-12-22");
        await expect(
          schedule.getByRole("heading", { name: "Missed", exact: true }),
        ).toBeVisible();
        await expect(
          schedule.getByText("Overdue Deadline", { exact: true }),
        ).toHaveCount(2);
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
