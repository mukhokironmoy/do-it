import { revealOrganization } from "./browser-actions";
import { expect, test } from "@playwright/test";
import { database, owner } from "./database";
import type { Item, TaskDetails } from "../src/api";
for (const width of [390, 1280])
  test.describe(String(width), () => {
    test.use({ hasTouch: width === 390 });
    test(
      "private capture and task completion at " + width,
      async ({ page }) => {
        // Hosted acceptance includes many sequential requests across the network.
        if (process.env.LIVE) test.setTimeout(120_000);
        const db = process.env.LIVE ? null : await database();
        try {
          // Live projects contain captured work and records from earlier runs.
          // Keep that condition in the isolated regression workflow too.
          if (db)
            await db.rpc(owner, {
              request_id: crypto.randomUUID(),
              item_kind: "board",
              parent: null,
              title: "Existing Board",
            });
          await page.setViewportSize({ width, height: 800 });
          let drop = true;
          let dropEdit = true;
          let dropComplete = true;
          let plannerSync: Promise<void> | undefined;
          let resumePlannerSync: (() => void) | undefined;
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
              if (path.endsWith("/logout"))
                return route.fulfill({ status: 204 });
              const name = path.split("/").pop();
              const args =
                name === "capture"
                  ? req.postDataJSON()
                  : [
                        "change_task",
                        "task_details",
                        "organize",
                        "planner",
                      ].includes(name!)
                    ? req.postDataJSON().input
                    : undefined;
              let json;
              try {
                json = await db.rpc(
                  req.headers().authorization === "Bearer test" ? owner : null,
                  args,
                  [
                    "change_task",
                    "task_details",
                    "organize",
                    "planner",
                  ].includes(name!)
                    ? name
                    : undefined,
                );
              } catch (error) {
                return route.fulfill({
                  status: 400,
                  json: { message: String(error) },
                });
              }
              if (args?.item_kind === "ordinary" && drop) {
                drop = false;
                return route.abort();
              }
              if (args?.action === "edit" && dropEdit) {
                dropEdit = false;
                return route.abort();
              }
              if (args?.action === "complete" && dropComplete) {
                dropComplete = false;
                return route.abort();
              }
              if (name === "planner") await plannerSync;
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
            if (!(await input.isVisible()) && label === "Board name")
              await click("New Board");
            if (!(await input.isVisible()) && label === "List name")
              await click("Add List");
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
          await add("List name", "Home queue");
          await click("Work " + suffix);
          const organize = async (title: string) => {
            await revealOrganization(page, title, width === 390);
            const button = page.getByRole("button", {
              name: "Organize " + title,
              exact: true,
            });
            if (width === 390) await button.tap();
            else {
              await button.focus();
              await page.keyboard.press("Enter");
            }
            return page.getByRole("dialog", {
              name: "Organize " + title,
              exact: true,
            });
          };
          let organization = await organize("Home " + suffix);
          await organization
            .getByLabel("Name", { exact: true })
            .fill("Personal " + suffix);
          if (db)
            plannerSync = new Promise<void>((resolve) => {
              resumePlannerSync = resolve;
            });
          await click("Save organization");
          if (db) {
            // The workspace response renames the open dialog before the planner
            // refetch completes. Its old accessible name disappearing is not a
            // signal that the save has finished and the dialog has closed.
            await expect(
              page
                .getByRole("dialog", {
                  name: "Organize Personal " + suffix,
                  exact: true,
                })
                .getByLabel("Name", { exact: true }),
            ).toBeDisabled();
            resumePlannerSync!();
            plannerSync = undefined;
          }
          await expect(page.getByRole("dialog")).toHaveCount(0);
          organization = await organize("Personal " + suffix);
          await organization
            .getByLabel("Name", { exact: true })
            .fill("Home " + suffix);
          await organization
            .getByRole("combobox", { name: "Position", exact: true })
            .selectOption({ label: "Before Work " + suffix });
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          organization = await organize("Reading");
          await organization
            .getByLabel("Name", { exact: true })
            .fill("Research");
          if (db) {
            const item = ((await db.rpc(owner)) as Item[]).find(
              (i) => i.title === "Reading",
            )!;
            await db.rpc(
              owner,
              {
                id: item.id,
                revision: item.revision,
                request_id: crypto.randomUUID(),
                title: "Reading on another device",
              },
              "organize",
            );
            await click("Save organization");
            await expect(organization.getByRole("alert")).toContainText(
              "Conflict",
            );
            await expect(
              organization.getByLabel("Name", { exact: true }),
            ).toHaveValue("Research");
            await click("Load current revision and keep input");
            organization = page.getByRole("dialog");
            await expect(
              organization.getByLabel("Name", { exact: true }),
            ).toHaveValue("Research");
          }
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          organization = await organize("Writing");
          await organization
            .getByRole("combobox", { name: "Position", exact: true })
            .selectOption({ label: "Before Research" });
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          organization = await organize("Edit");
          await organization
            .getByRole("combobox", { name: "Position", exact: true })
            .selectOption({ label: "Before Draft" });
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          organization = await organize("Draft");
          await organization
            .getByLabel("Destination Board")
            .selectOption({ label: "Home " + suffix });
          await organization
            .getByLabel("Destination List")
            .selectOption({ label: "Home queue" });
          await click("Cancel");
          await expect(
            page.getByRole("button", {
              name: "Task actions for Draft",
              exact: true,
            }),
          ).toBeFocused();
          await page.reload();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toBeVisible();
          organization = await organize("Draft");
          await organization
            .getByLabel("Destination Board")
            .selectOption({ label: "Home " + suffix });
          await organization
            .getByLabel("Destination List")
            .selectOption({ label: "Home queue" });
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await expect(
            page.getByRole("heading", { name: "Boards", exact: true }),
          ).toBeFocused();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toHaveCount(0);
          await click("Home " + suffix);
          await page.reload();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toBeVisible();
          organization = await organize("Draft");
          await organization
            .getByLabel("Destination Board")
            .selectOption({ label: "Work " + suffix });
          await organization
            .getByLabel("Destination List")
            .selectOption({ label: "Writing" });
          await click("Save organization");
          await expect(page.getByRole("dialog")).toHaveCount(0);
          await click("Work " + suffix);
          await page.reload();
          const queues = page.locator("section[aria-labelledby]");
          await expect(queues.nth(0).getByRole("heading")).toHaveText(
            "Writing",
          );
          await expect(queues.nth(1).getByRole("heading")).toHaveText(
            "Research",
          );
          await expect(
            queues
              .nth(0)
              .locator("li")
              .nth(0)
              .getByRole("button", { name: "Edit", exact: true }),
          ).toBeVisible();
          await expect(
            queues
              .nth(0)
              .locator("li")
              .nth(1)
              .getByRole("button", { name: "Draft", exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toBeVisible();
          if (width === 1280) {
            const handle = page.getByRole("button", {
              name: "Drag Draft",
              exact: true,
            });
            const target = page.getByRole("button", {
              name: "Edit",
              exact: true,
            });
            await handle.scrollIntoViewIfNeeded();
            const start = (await handle.boundingBox())!;
            const end = (await target.boundingBox())!;
            await page.mouse.move(
              start.x + start.width / 2,
              start.y + start.height / 2,
            );
            await page.mouse.down();
            await page.mouse.move(
              end.x + end.width / 2,
              end.y + end.height / 2,
              { steps: 8 },
            );
            await page.mouse.up();
            await expect(
              queues
                .nth(0)
                .locator("li")
                .nth(0)
                .getByRole("button", { name: "Draft", exact: true }),
            ).toBeVisible();
            await page.reload();
            await expect(
              queues
                .nth(0)
                .locator("li")
                .nth(0)
                .getByRole("button", { name: "Draft", exact: true }),
            ).toBeVisible();
          }
          await expect(
            page
              .getByLabel("Board selector")
              .getByRole("button")
              .filter({
                hasText: new RegExp(`^(Home|Work) ${suffix}$`),
              }),
          ).toHaveText(["Home " + suffix, "Work " + suffix]);
          await expect(page.locator("body")).toHaveJSProperty(
            "scrollWidth",
            width,
          );
          await click("Draft");
          const dialog = page.getByRole("dialog", { name: "Task details" });
          await expect(dialog).toBeVisible();
          await dialog
            .getByLabel("Description", { exact: true })
            .fill("Retain these notes");
          await dialog.getByLabel("Priority", { exact: true }).fill("9");
          await dialog.getByLabel("Label name", { exact: true }).fill("Focus");
          await click("Add label");
          await dialog
            .getByLabel("Checklist item", { exact: true })
            .fill("Review notes");
          await click("Add checklist item");

          if (db) {
            await expect(dialog.getByRole("alert")).toBeVisible();
            await expect(
              dialog.getByLabel("Description", { exact: true }),
            ).toHaveValue("Retain these notes");
            await click("Retry save");
          }
          await expect(
            dialog.getByText("Saved", { exact: true }),
          ).toBeVisible();
          if (db && width === 1280) {
            const task = ((await db.rpc(owner)) as Item[]).find(
              (i) => i.title === "Draft",
            )!;
            const current = (await db.rpc(
              owner,
              { id: task.id },
              "task_details",
            )) as TaskDetails;
            await db.rpc(
              owner,
              {
                ...current,
                request_id: crypto.randomUUID(),
                action: "edit",
                description: "Changed on another device",
              },
              "change_task",
            );
            await dialog
              .getByLabel("Description", { exact: true })
              .fill("Draft before revision reload");

            await expect(dialog.getByRole("alert")).toContainText("Conflict");
            let release!: () => void;
            let requested!: () => void;
            const gate = new Promise<void>((resolve) => {
              release = resolve;
            });
            const started = new Promise<void>((resolve) => {
              requested = resolve;
            });
            const delay = async (route: import("@playwright/test").Route) => {
              requested();
              await gate;
              await route.fallback();
            };
            await page.route("**/rpc/task_details", delay);
            page.once("dialog", (dialog) => dialog.accept());
            await click("Load current revision and keep input");
            await started;
            await dialog
              .getByLabel("Description", { exact: true })
              .fill("Typed while revision was loading");
            release();
            await expect(
              dialog.getByLabel("Description", { exact: true }),
            ).toBeEnabled();
            await expect(
              dialog.getByLabel("Description", { exact: true }),
            ).toHaveValue("Typed while revision was loading");
            await page.unroute("**/rpc/task_details", delay);

            await expect(
              dialog.getByText("Saved", { exact: true }),
            ).toBeVisible();
          }
          await click("Close");
          await page.reload();
          await expect(
            page.getByText("0/1 done", { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByText("Priority 9", { exact: true }),
          ).toBeVisible();
          await expect(page.getByText("Focus", { exact: true })).toBeVisible();
          await click("Complete Draft");
          await expect(dialog).toBeVisible();
          await expect(
            dialog.getByRole("button", { name: "Complete Task", exact: true }),
          ).toBeDisabled();
          await dialog
            .getByRole("checkbox", { name: "Review notes", exact: true })
            .check();

          await expect(
            dialog.getByRole("button", { name: "Complete Task", exact: true }),
          ).toBeEnabled();
          await click("Complete Task");
          await expect(dialog).toHaveCount(0);
          if (db) {
            await expect(page.getByRole("alert")).toContainText(
              "Completion unconfirmed",
            );
            await page.evaluate(() => {
              for (const value of ["hidden", "visible"]) {
                Object.defineProperty(document, "visibilityState", {
                  configurable: true,
                  value,
                });
                window.dispatchEvent(new Event("visibilitychange"));
              }
            });
            await expect(
              page.getByRole("button", { name: "Draft", exact: true }),
            ).toHaveCount(0);
            await click("Retry completion");
          }
          await expect(
            page.getByRole("button", { name: "Undo", exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toHaveCount(0);
          await click("Undo");
          await expect(
            page.getByText("1/1 done", { exact: true }),
          ).toBeVisible();
          await click("Complete Draft");
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toHaveCount(0);
          await page.reload();
          await expect(
            page.getByRole("button", { name: "Draft", exact: true }),
          ).toHaveCount(0);
          await click("Edit");
          await dialog
            .getByLabel("Reusable label", { exact: true })
            .selectOption("Focus");

          await expect(
            dialog.getByText("Saved", { exact: true }),
          ).toBeVisible();
          await click("Close");
          await click("Complete Edit");
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toHaveCount(0);
          const editUndo = page
            .getByRole("status", { name: "Completion: Edit", exact: true })
            .getByRole("button", { name: "Undo", exact: true });
          if (width === 390) await editUndo.tap();
          else await editUndo.click();
          await expect(
            page.getByRole("button", { name: "Edit", exact: true }),
          ).toBeVisible();
          if (width === 390) await click("More");
          await click("Sign out");
          await expect(page.getByLabel("Password")).toBeVisible();
          await page.reload();
          await expect(page.getByLabel("Password")).toBeVisible();
        } finally {
          await db?.close();
        }
      },
    );
  });
