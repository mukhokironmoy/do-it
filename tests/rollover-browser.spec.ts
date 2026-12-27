import { test, expect } from "@playwright/test";
import { owner } from "./database";
import type { TaskDetails } from "../src/api";
import { rotationFixture } from "./rotation-fixture";
for (const width of [390, 1280]) {
  test.describe(`Rollover ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    test("navigate saved, recovered and future dates after downtime", async ({
      page,
    }) => {
      test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
      const f = await rotationFixture(["A"], [2]);
      try {
        const appointment = ((await f.db.rpc(owner)) as TaskDetails[]).find(
          (t) => t.title === "A3",
        )!;
        await f.db.rpc(
          owner,
          {
            ...appointment,
            action: "edit",
            scheduled_date: "2026-12-25",
            scheduled_start: "09:00",
            scheduled_end: "10:00",
            request_id: crypto.randomUUID(),
          },
          "change_task",
        );
        const monday = await f.call({ action: "ensure" });
        await f.change({
          action: "weekday",
          weekday: 4,
          template_id: f.template,
        });
        await f.change({
          action: "weekday",
          weekday: 5,
          template_id: f.template,
        });
        await f.db.setDate("2026-12-24");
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

        await page.goto("/");
        await page
          .getByLabel("Email", { exact: true })
          .fill("owner@example.org");
        await page
          .getByLabel("Password", { exact: true })
          .fill("test-password");
        await page
          .getByRole("button", { name: "Sign in", exact: true })
          .click();
        await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
          "2026-12-24",
        );
        await expect(
          page.getByRole("button", { name: "A1", exact: true }),
        ).toBeVisible();
        await page.getByLabel("Date", { exact: true }).fill("2026-12-21");
        await expect(
          page.getByRole("button", { name: "A1", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Refresh", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Complete A1", exact: true }),
        ).toBeDisabled();
        await page.getByLabel("Date", { exact: true }).fill("2026-12-22");
        await expect(
          page.getByText("No saved Daily Plan.", { exact: false }),
        ).toBeVisible();
        await page.getByLabel("Date", { exact: true }).fill("2026-12-25");
        await expect(
          page.getByText("No saved Daily Plan.", { exact: false }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "A3", exact: true }),
        ).toBeVisible();
        await page.getByLabel("Date", { exact: true }).fill("2026-12-24");
        await expect(
          page.getByRole("button", { name: "A1", exact: true }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Synchronize", exact: true })
          .click();
        await f.db.setDate("2026-12-25");
        await page
          .getByRole("button", { name: "Synchronize", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "Refresh", exact: true }),
        ).toHaveCount(0);
        await page.reload();
        await expect(
          page.getByRole("button", { name: "A1", exact: true }),
        ).toBeVisible();
        expect(
          (await f.call({ action: "read", date: "2026-12-21" })).plan,
        ).toEqual(monday.plan);
        expect(
          (await f.call({ action: "read", date: "2026-12-25" })).plan,
        ).not.toBeNull();
      } finally {
        await f.db.close();
      }
    });
  });
}
