import { revealOrganization } from "./browser-actions";
import { test, expect } from "@playwright/test";
import { owner } from "./database";
import { rotationFixture } from "./rotation-fixture";

for (const width of [390, 1280]) {
  test.describe(`Safe data management ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    test("confirm and cancel date loss, recurrence loss and permanent cascades", async ({
      page,
    }) => {
      test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
      const f = await rotationFixture(["A", "B"], [2]);
      try {
        await f.db.rpc(
          owner,
          {
            action: "daily_list",
            id: f.lists[1],
            revision: 0,
            list_type: "daily",
            allowance: 2,
            boundary: "wrap",
            request_id: crypto.randomUUID(),
          },
          "organize",
        );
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
          if (name.startsWith("Organize "))
            await revealOrganization(page, name.slice(9), width === 390);
          const button = page.getByRole("button", { name, exact: true });
          if (width === 390) await button.tap();
          else await button.click();
        };
        await page.goto("/");
        await page
          .getByLabel("Email", { exact: true })
          .fill("owner@example.org");
        await page
          .getByLabel("Password", { exact: true })
          .fill("test-password");
        await click("Sign in");
        if (width === 390) await click("Menu");
        await page.getByRole("link", { name: "Boards", exact: true }).click();
        await click("A1");
        await page.getByLabel("Deadline", { exact: true }).fill("2026-12-23");
        await page.getByLabel("Due time", { exact: true }).fill("12:00");
        await page
          .getByLabel("Scheduled date", { exact: true })
          .fill("2026-12-22");
        await page.getByLabel("Scheduled start", { exact: true }).fill("09:00");
        await page.getByLabel("Scheduled end", { exact: true }).fill("10:00");

        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Close");
        await click("Organize A1");
        await page
          .getByRole("combobox", { name: "Destination List", exact: true })
          .selectOption(f.lists[1]);
        page.once("dialog", async (dialog) => {
          expect(dialog.message()).toContain("2026-12-23 12:00");
          expect(dialog.message()).toContain("2026-12-22 09:00:00–10:00:00");
          await dialog.dismiss();
        });
        await click("Save organization");
        await expect(
          page.getByRole("dialog", { name: "Organize A1", exact: true }),
        ).toBeVisible();
        await click("Cancel");
        await page.reload();
        await click("A1");
        await expect(page.getByLabel("Deadline", { exact: true })).toHaveValue(
          "2026-12-23",
        );
        await click("Close");
        await click("Organize A1");
        await page
          .getByRole("combobox", { name: "Destination List", exact: true })
          .selectOption(f.lists[1]);
        page.once("dialog", (dialog) => dialog.accept());
        await click("Save organization");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await click("Organize A1");
        await page
          .getByRole("combobox", { name: "Destination List", exact: true })
          .selectOption(f.lists[0]);
        page.once("dialog", async (dialog) => {
          expect(dialog.message()).toContain("removes recurrence");
          await dialog.dismiss();
        });
        await click("Save organization");
        await expect(
          page.getByRole("dialog", { name: "Organize A1", exact: true }),
        ).toBeVisible();
        page.once("dialog", (dialog) => dialog.accept());
        await click("Save organization");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        // Task cancellation changes nothing, then confirmation removes it.
        await click("Organize B1");
        await click("Delete B1");
        const taskDialog = page.getByRole("dialog", {
          name: "Delete B1",
          exact: true,
        });
        await expect(taskDialog).toContainText(
          "entire recurring Task definition",
        );
        await click("Cancel deletion");
        await page.reload();
        await expect(
          page.getByRole("button", { name: "B1", exact: true }),
        ).toBeVisible();
        await click("Organize B1");
        await click("Delete B1");
        await click("Confirm permanent deletion");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "B1", exact: true }),
        ).toHaveCount(0);
        for (const [title, lists, tasks] of [
          ["A", 1, 3],
          ["Work", 1, 2],
        ] as const) {
          await click("Organize " + title);
          await click("Delete " + title);
          await expect(page.getByRole("dialog")).toContainText(
            `${lists} Lists and ${tasks} Tasks`,
          );
          await click("Cancel deletion");
          await click("Organize " + title);
          await click("Delete " + title);
          await click("Confirm permanent deletion");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await page.reload();
          await expect(
            page.getByRole("button", { name: "Delete " + title, exact: true }),
          ).toHaveCount(0);
        }
      } finally {
        await f.db.close();
      }
    });
  });
}
