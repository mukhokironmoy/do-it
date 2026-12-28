import { expect, test } from "@playwright/test";
import { database, owner } from "./database";
import { connectBrowser } from "./browser-transport";

for (const width of [390, 1280]) {
  test.describe(`save then complete ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    for (const failSync of [false, true])
      test(`${failSync ? "a failed view reload can be retried before completion" : "a saved Task completes immediately after closing details on a slow connection"}`, async ({
        page,
      }) => {
        test.skip(
          !!process.env.LIVE,
          "Uses isolated migrated database and transport latency",
        );
        const db = await database();
        try {
          const ids = [
            crypto.randomUUID(),
            crypto.randomUUID(),
            crypto.randomUUID(),
          ];
          for (const [index, kind] of [
            "board",
            "regular",
            "ordinary",
          ].entries())
            await db.rpc(owner, {
              request_id: ids[index],
              item_kind: kind,
              parent: ids[index - 1] ?? null,
              title: ["Work", "Inbox", "Edit"][index],
            });
          await page.setViewportSize({ width, height: 850 });
          await connectBrowser(page, db);
          await page.goto("/boards");
          await page
            .getByLabel("Email", { exact: true })
            .fill("owner@example.org");
          await page
            .getByLabel("Password", { exact: true })
            .fill("test-password");
          const activate = async (name: string) => {
            const button = page.getByRole("button", { name, exact: true });
            if (width === 390) await button.tap();
            else await button.click();
          };
          await activate("Sign in");
          await activate("Edit");
          const dialog = page.getByRole("dialog", { name: "Task details" });
          await dialog.getByLabel("Label name", { exact: true }).fill("Focus");
          await activate("Add label");
          if (failSync) {
            await expect(
              dialog.getByText("Saved", { exact: true }),
            ).toBeVisible();
          }
          const editRequests: string[] = [];
          page.on("request", (request) => {
            if (request.url().endsWith("/rpc/change_task")) {
              const input = request.postDataJSON().input;
              if (input.action === "edit") editRequests.push(input.request_id);
            }
          });
          let failWorkspace = failSync;
          // Reproduce a hosted round trip: the edit response arrives well before
          // the workspace refetch, so the underlying card initially has an old revision.
          await page.route("**/rest/v1/rpc/workspace", async (route) => {
            if (failWorkspace)
              return route.fulfill({
                status: 503,
                json: { message: "Workspace temporarily unavailable" },
              });
            await new Promise((resolve) => setTimeout(resolve, 1500));
            await route.fallback();
          });

          await dialog
            .getByLabel("Description", { exact: true })
            .fill("Saved during slow reload");
          if (failSync) {
            await expect(dialog.getByRole("alert")).toContainText(
              "Save unconfirmed",
            );
            await expect(
              dialog.getByText("Saved", { exact: true }),
            ).toHaveCount(0);
            await expect(
              dialog.getByRole("button", {
                name: "Complete Task",
                exact: true,
              }),
            ).toBeDisabled();
            failWorkspace = false;
            await activate("Retry save");
          }
          await expect(
            dialog.getByText("Saved", { exact: true }),
          ).toBeVisible();
          expect(editRequests).toHaveLength(failSync ? 2 : 1);
          if (failSync) expect(editRequests[1]).toBe(editRequests[0]);
          await activate("Close");
          await activate("Complete Edit");
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toHaveCount(0);
          await expect(
            page.getByText("Completion unconfirmed.", { exact: false }),
          ).toHaveCount(0);
          await activate("Undo");
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toBeVisible();
          await expect(page.getByText("Focus", { exact: true })).toBeVisible();
          await page.reload();
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toBeVisible();
        } finally {
          await db.close();
        }
      });
  });
}
