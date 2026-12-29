import { revealOrganization, planAction } from "./browser-actions";
import { test, expect } from "@playwright/test";
import { database, owner } from "./database";

for (const width of [390, 1280]) {
  test.describe(`Daily Lists ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    test("configure reusable definitions and synchronize completion and Skip today after reload", async ({
      page,
    }) => {
      test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
      const db = await database();
      try {
        let parent: string | null = null;
        for (const [kind, title] of [
          ["board", "Health"],
          ["regular", "Exercise"],
          ["ordinary", "Stretch"],
        ]) {
          const id = crypto.randomUUID();
          await db.rpc(owner, {
            request_id: id,
            item_kind: kind,
            title,
            parent,
          });
          parent = id;
        }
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
            const json = await db.rpc(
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
        await click("Organize Exercise");
        await page
          .getByLabel("List type", { exact: true })
          .selectOption("daily");
        await page.getByLabel("Rotational allowance").fill("2");
        await page.getByLabel("Cycle boundary").selectOption("finish-cycle");
        await click("Save organization");
        await click("Stretch");
        await page
          .getByLabel("Recurrence", { exact: true })
          .selectOption("mandatory");

        await expect(page.getByRole("status")).toContainText("Saved");
        await click("Close");
        await navigate("Daily Tasks");
        await click("Refresh");
        await expect(
          page.getByRole("heading", { name: "Dailies", exact: true }),
        ).toBeVisible();
        await click("Complete Stretch");
        await expect(
          page.getByRole("button", { name: "Stretch", exact: true }),
        ).toHaveCount(0);
        await click("Undo");
        await planAction(page, "Stretch", "Skip Stretch today");
        await click("Refresh");
        await expect(
          page.getByRole("button", { name: "Stretch", exact: true }),
        ).toHaveCount(0);
        await page.reload();
        await navigate("Boards");
        await expect(
          page.getByText("Mandatory daily · Skipped today", { exact: true }),
        ).toBeVisible();
        // A second definition remains reusable after a direct Board completion.
        await page.getByLabel("Task in Exercise", { exact: true }).fill("Abs");
        await page
          .getByLabel("Task in Exercise", { exact: true })
          .press("Enter");
        await click("Organize Abs");
        await page
          .getByLabel("Add Abs to today", { exact: true })
          .selectOption({ label: "Dailies" });
        await click("Cancel");
        await click("Complete Abs");
        await page.getByText("Completed daily (1)", { exact: true }).click();
        await expect(
          page.getByText("Rotational · Completed today", { exact: true }),
        ).toBeVisible();
        await click("Undo");
        await expect(
          page.getByRole("button", { name: "Complete Abs", exact: true }),
        ).toBeEnabled();
        await click("Complete Abs");
        await page.reload();
        await page.getByText("Completed daily (1)", { exact: true }).click();
        await expect(
          page.getByRole("button", { name: "Abs", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Complete Abs", exact: true }),
        ).toBeDisabled();
        await navigate("Daily Tasks");
        await click("Synchronize");
        await expect(
          page.getByRole("button", { name: "Abs", exact: true }),
        ).toHaveCount(0);
        await navigate("Boards");
        await click("Organize Exercise");
        await page
          .getByLabel("List type", { exact: true })
          .selectOption("regular");
        page.once("dialog", (dialog) => dialog.dismiss());
        await click("Save organization");
        await click("Cancel");
        await click("Organize Exercise");
        await expect(page.getByLabel("List type", { exact: true })).toHaveValue(
          "daily",
        );
        await click("Cancel");
      } finally {
        await db.close();
      }
    });
  });
}
