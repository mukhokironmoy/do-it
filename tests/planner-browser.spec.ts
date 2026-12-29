import {
  revealOrganization,
  addExisting,
  planAction,
  openOverview,
} from "./browser-actions";
import { expect, test } from "@playwright/test";
import { database, owner } from "./database";

for (const width of [390, 1280])
  test.describe(`manual planner ${width}`, () => {
    test.use({ hasTouch: width === 390 });
    test("configure templates, edit a blank day and complete from either view after reload", async ({
      page,
    }) => {
      test.skip(!!process.env.LIVE, "Uses isolated migrated test database");
      const db = await database();
      try {
        const capture = async (
          kind: string,
          title: string,
          parent: string | null = null,
        ) => {
          const id = crypto.randomUUID();
          await db.rpc(owner, {
            request_id: id,
            item_kind: kind,
            title,
            parent,
          });
          return id;
        };
        const board = await capture("board", "Work");
        const list = await capture("regular", "Inbox", board);
        await capture("ordinary", "Draft", list);
        await capture("ordinary", "Review", list);
        await page.setViewportSize({ width, height: 850 });
        let dropDaySave = true;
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
            if (
              name === "planner" &&
              req.postDataJSON().input.action === "edit_day" &&
              dropDaySave
            ) {
              dropDaySave = false;
              return route.abort();
            }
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
        await expect(
          page.getByText("Nothing planned for today.", { exact: false }),
        ).toBeVisible();
        await click("Plan");
        await click("Add Block");
        await page
          .getByLabel("Block name", { exact: true })
          .fill("Manual Block");
        await click("Apply Changes");
        await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
          "Save unconfirmed",
        );
        await expect(
          page.getByLabel("Block name", { exact: true }),
        ).toHaveValue("Manual Block");
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Retry planner save", exact: true })
          .click();
        await expect(
          page.getByLabel("Block name", { exact: true }),
        ).toHaveCount(0);
        await addExisting(page, "Manual Block", "Work / Inbox", "Draft");
        await expect(
          page.getByRole("button", { name: "Draft", exact: true }),
        ).toBeVisible();
        await page.reload();
        await expect(
          page.getByRole("button", { name: "Draft", exact: true }),
        ).toBeVisible();
        await capture("ordinary", "Arrived remotely", list);
        await click("Synchronize");
        await click("Add Task to Manual Block");
        await page
          .getByLabel("Source List", { exact: true })
          .selectOption({ label: "Work / Inbox" });
        await expect(
          page.getByLabel("Existing Task", { exact: true }).locator("option"),
        ).toContainText(["Choose a Task", "Review", "Arrived remotely"]);
        await click("Cancel");
        await navigate("Boards");
        await click("Organize Review");
        await page
          .getByLabel("Add Review to today")
          .selectOption({ label: "Manual Block" });
        await click("Cancel");
        await navigate("Daily Tasks");
        await expect(
          page.getByRole("button", { name: "Review", exact: true }),
        ).toBeVisible();
        await planAction(page, "Review", "Move Review up");
        await page.reload();
        await expect(
          page.locator("section[aria-label='Manual Block'] li").first(),
        ).toContainText("Review");
        await click("Draft");
        const dialog = page.getByRole("dialog", { name: "Task details" });
        await dialog
          .getByLabel("Description", { exact: true })
          .fill("Shared notes");

        await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
        await click("Close");
        await click("Complete Draft");
        await expect(
          page.getByRole("button", { name: "Draft", exact: true }),
        ).toBeHidden();
        await click("Undo");
        await navigate("Boards");
        await expect(
          page.getByLabel("Has description", { exact: true }),
        ).toBeVisible();
        await click("Draft");
        await expect(
          dialog.getByLabel("Description", { exact: true }),
        ).toHaveValue("Shared notes");
        await click("Close");
        await click("Complete Draft");
        await navigate("Daily Tasks");
        await expect(
          page.getByRole("button", { name: "Draft", exact: true }),
        ).toBeHidden();
        await page
          .getByLabel("Template for this date")
          .selectOption("__manage");
        await page.getByLabel("New category", { exact: true }).fill("Focus");
        await click("Create category");
        await page
          .getByLabel("Category for Inbox")
          .selectOption({ label: "Focus" });
        await click("Create template");
        await page
          .getByLabel("Template name", { exact: true })
          .fill("Working day");
        await click("Add Block");
        await page.getByLabel("Block name", { exact: true }).fill("Morning");
        await page
          .getByLabel("Block category", { exact: true })
          .selectOption({ label: "Focus" });
        await expect(
          page.getByRole("checkbox", { name: "Inbox", exact: true }),
        ).toBeChecked();
        await page.getByLabel("Start time").fill("09:00");
        await page.getByLabel("End time").fill("12:00");
        await click("Save template");
        await expect(
          page.getByLabel("Template name", { exact: true }),
        ).toHaveCount(0);
        await page
          .getByLabel("Monday", { exact: true })
          .selectOption({ label: "Working day" });
        await click("Close dialog");
        page.once("dialog", (d) => d.accept());
        await page
          .getByLabel("Template for this date")
          .selectOption({ label: "Working day" });
        await expect(
          page.getByRole("heading", { name: "Morning", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Review", exact: true }),
        ).toBeVisible();
        await click("Plan");
        await page.getByLabel("Block name", { exact: true }).fill("Today only");
        await click("Apply Changes");
        await page
          .getByLabel("Template for this date")
          .selectOption("__manage");
        await click("Edit Working day");
        await expect(
          page.getByLabel("Block name", { exact: true }),
        ).toHaveValue("Morning");
        await click("Cancel template edit");
        await page.reload();
        await expect(
          page.getByRole("heading", { name: "Today only", exact: true }),
        ).toBeVisible();
        await page
          .getByLabel("Template for this date")
          .selectOption("__manage");
        page.once("dialog", (dialog) => dialog.accept());
        await click("Delete Working day");
        await expect(
          page.getByRole("button", { name: "Delete Working day", exact: true }),
        ).toHaveCount(0);
        await click("Close dialog");
        await expect(
          page.getByRole("heading", { name: "Today only", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByLabel("Template for this date").locator("option:checked"),
        ).toHaveText("Working day (saved snapshot)");
        page.once("dialog", (d) => d.accept());
        await page
          .getByLabel("Template for this date")
          .selectOption({ label: "Blank day" });
        await openOverview(page);
        await expect(page.locator(".postponed summary")).toBeVisible();
        await page.reload();
        await expect(page.getByLabel("Template for this date")).toHaveValue("");
      } finally {
        await db.close();
      }
    });
  });
