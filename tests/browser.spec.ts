import { expect, test } from "@playwright/test";
import { database, owner } from "./database";
for (const width of [390, 1280])
  test.describe(String(width), () => {
    test.use({ hasTouch: width === 390 });
    test("private capture at " + width, async ({ page }) => {
      const db = process.env.LIVE ? null : await database();
      try {
        await page.setViewportSize({ width, height: 800 });
        let drop = true;
        if (db)
          await page.route("http://127.0.0.1:54321/**", async (route) => {
            const req = route.request();
            const path = new URL(req.url()).pathname;
            if (path.endsWith("/token"))
              return route.fulfill({
                json: {
                  access_token: "test",
                  refresh_token: "refresh",
                  expires_in: 3600,
                  token_type: "bearer",
                  user: { id: owner },
                },
              });
            if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
            const args = path.endsWith("/capture")
              ? req.postDataJSON()
              : undefined;
            const json = await db.rpc(
              req.headers().authorization === "Bearer test" ? owner : null,
              args,
            );
            if (args?.item_kind === "ordinary" && drop) {
              drop = false;
              return route.abort();
            }
            return route.fulfill({ json });
          });
        await page.goto("/");
        await page
          .getByLabel("Email")
          .fill(process.env.TEST_EMAIL || "test@example.org");
        await page
          .getByLabel("Password")
          .fill(process.env.TEST_PASSWORD || "test-password");
        const click = (name: string) =>
          width === 390
            ? page.getByRole("button", { name, exact: true }).tap()
            : page.getByRole("button", { name, exact: true }).click();
        await click("Sign in");
        await expect(
          page.getByRole("heading", { name: "Daily Tasks" }),
        ).toBeVisible();
        if (width < 640) await click("Menu");
        await page.getByRole("link", { name: "Boards", exact: true }).click();
        const add = async (label: string, title: string) => {
          const input = page.getByLabel(label, { exact: true });
          await input.fill(title);
          if (width === 390) await click("Add " + label);
          else await input.press("Enter");
        };
        const suffix = crypto.randomUUID().slice(0, 6);
        await add("Board name", "Work " + suffix);
        await expect(
          page.getByRole("heading", { name: "Work " + suffix }),
        ).toBeVisible();
        await add("List name", "Reading");
        await expect(
          page.getByLabel("Task in Reading", { exact: true }),
        ).toBeVisible();
        await add("List name", "Writing");
        await click("Writing");
        await expect(
          page.getByRole("heading", { name: "Writing" }),
        ).toBeFocused();
        await add("Task in Writing", "Draft");
        if (db) {
          await expect(
            page.getByLabel("Task in Writing", { exact: true }),
          ).toHaveValue("Draft");
          await click("Retry");
        }
        await expect(page.getByText("Draft", { exact: true })).toBeVisible();
        await add("Task in Writing", "Edit");
        await expect(page.getByText("Edit", { exact: true })).toBeVisible();
        await add("Board name", "Home " + suffix);
        await expect(
          page.getByRole("heading", { name: "Home " + suffix }),
        ).toBeVisible();
        await expect(page.getByText("Draft", { exact: true })).toHaveCount(0);
        await click("Work " + suffix);
        await page.reload();
        await expect(
          page.getByRole("region", { name: "Writing" }).getByRole("listitem"),
        ).toHaveText(["Draft", "Edit"]);
        await click("Sign out");
        await expect(page.getByLabel("Password")).toBeVisible();
        await page.reload();
        await expect(page.getByLabel("Password")).toBeVisible();
      } finally {
        await db?.close();
      }
    });
  });
