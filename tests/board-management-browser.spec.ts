import { expect, test } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";

for (const width of [390, 1280])
  test(`List settings, shared capture and cross-Board movement at ${width}`, async ({
    page,
  }) => {
    const f = await rotationFixture(["Inbox", "Research"], [0]);
    try {
      await f.capture("board", "Home");
      await connectBrowser(page, f.db);
      await page.setViewportSize({ width, height: 850 });
      await page.goto("/boards");
      await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
      await page.getByLabel("Password", { exact: true }).fill("test-password");
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await click("Sign in");
      await click("Organize Inbox");
      const settings = page.getByRole("dialog", {
        name: "Organize Inbox",
        exact: true,
      });
      const mapping = settings.getByLabel("Category for Inbox", {
        exact: true,
      });
      await mapping.selectOption("");
      await expect(mapping).toHaveValue("");
      await mapping.selectOption(f.category);
      await expect(mapping).toHaveValue(f.category);
      await settings
        .getByLabel("List type", { exact: true })
        .selectOption("daily");
      await settings
        .getByLabel("Rotational allowance", { exact: true })
        .fill("3");
      await settings
        .getByLabel("Cycle boundary", { exact: true })
        .selectOption("finish-cycle");
      await click("Save organization");
      await expect(settings).toHaveCount(0);
      await click("Add Task");
      const capture = page.getByRole("dialog", {
        name: "Add Task",
        exact: true,
      });
      await capture
        .getByLabel("Source List", { exact: true })
        .selectOption(f.lists[0]);
      await capture
        .getByLabel("Task title", { exact: true })
        .fill("Captured globally");
      await capture.getByLabel("Task title", { exact: true }).press("Enter");
      await expect(
        capture.getByLabel("Task title", { exact: true }),
      ).toHaveValue("");
      await click("Close capture");
      await expect(
        page.getByRole("button", { name: "Captured globally", exact: true }),
      ).toBeVisible();
      await click("Organize Inbox");
      await settings
        .getByLabel("Destination Board", { exact: true })
        .selectOption({ label: "Home" });
      await click("Cancel");
      await expect(
        page.getByRole("heading", { name: "Inbox", exact: true }),
      ).toBeVisible();
      await click("Organize Inbox");
      await settings
        .getByLabel("Destination Board", { exact: true })
        .selectOption({ label: "Home" });
      await click("Save organization");
      await expect(settings).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Boards", exact: true }),
      ).toBeFocused();
      await click("Home");
      await page.reload();
      await expect(
        page.getByRole("button", { name: "Captured globally", exact: true }),
      ).toBeVisible();
      await click("Organize Inbox");
      await expect(
        settings.getByLabel("List type", { exact: true }),
      ).toHaveValue("daily");
      await expect(
        settings.getByLabel("Rotational allowance", { exact: true }),
      ).toHaveValue("3");
      await expect(
        settings.getByLabel("Cycle boundary", { exact: true }),
      ).toHaveValue("finish-cycle");
      await expect(
        settings.getByLabel("Category for Inbox", { exact: true }),
      ).toHaveValue(f.category);
      await click("Cancel");
      await click("Captured globally");
      const editor = page.getByRole("dialog", {
        name: "Task details",
        exact: true,
      });
      await expect(editor).toContainText("Home / Inbox");
      await expect(
        editor.getByLabel("Recurrence", { exact: true }),
      ).toHaveValue("rotational");
      await editor
        .getByRole("button", {
          name: "Organize Captured globally",
          exact: true,
        })
        .click();
      const movement = page.getByRole("dialog", {
        name: "Organize Captured globally",
        exact: true,
      });
      await expect(movement).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(movement).toHaveCount(0);
      await expect(editor).toBeVisible();
      await editor.getByRole("button", { name: "Close", exact: true }).focus();
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
    } finally {
      await f.db.close();
    }
  });
