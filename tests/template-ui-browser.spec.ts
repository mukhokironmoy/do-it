import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";

test.beforeEach(() =>
  test.skip(!!process.env.LIVE, "Uses isolated migrated test database"),
);

test("template draft cancels without mutation and saves numeric N, eligible List order and exclusions", async ({
  page,
}) => {
  const f = await rotationFixture(["A", "B"], [1, 0]);
  try {
    const original = await f.call({ action: "ensure" });
    await connectBrowser(page, f.db);
    await page.goto("/");
    await page.getByLabel("Email").fill("owner@example.org");
    await page.getByLabel("Password").fill("password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByLabel("Template for this date").selectOption("__manage");
    const dialog = page.getByRole("dialog", {
      name: "Manage Templates",
      exact: true,
    });
    await dialog.getByRole("button", { name: "Edit Day", exact: true }).click();
    await dialog
      .getByLabel("Template name", { exact: true })
      .fill("Unsaved template name");
    await dialog
      .getByRole("button", { name: "Cancel template edit", exact: true })
      .click();
    expect((await f.call({ action: "read" })).templates).toEqual(
      original.templates,
    );
    await dialog.getByRole("button", { name: "Edit Day", exact: true }).click();
    const block = dialog.locator("[data-editor-block]").first();
    await block
      .getByRole("button", { name: "Earlier List B", exact: true })
      .click();
    await block.getByRole("checkbox", { name: "A", exact: true }).uncheck();
    const target = block.getByLabel("Automatic workload target (N)", {
      exact: true,
    });
    for (const invalid of ["-1", "1.5"]) {
      await target.fill(invalid);
      await dialog
        .getByRole("button", { name: "Save template", exact: true })
        .click();
      expect((await f.call({ action: "read" })).templates).toEqual(
        original.templates,
      );
      await expect(
        dialog.getByLabel("Template name", { exact: true }),
      ).toBeVisible();
    }
    await target.fill("0");
    await dialog
      .getByRole("button", { name: "Save template", exact: true })
      .click();
    await expect(
      dialog.getByLabel("Template name", { exact: true }),
    ).toHaveCount(0);
    const saved = await f.call({ action: "read" });
    expect(saved.templates[0].blocks[0]).toMatchObject({
      id: f.blocks[0].id,
      n: 0,
      category: f.category,
      list_order: [f.lists[1], f.lists[0]],
      excluded: [f.lists[0]],
    });
    expect(saved.plan).toEqual(original.plan);
    await dialog
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page.reload();
    await page.getByLabel("Template for this date").selectOption("__manage");
    await dialog.getByRole("button", { name: "Edit Day", exact: true }).click();
    await expect(
      dialog
        .locator("[data-editor-block]")
        .first()
        .getByRole("checkbox", { name: "A", exact: true }),
    ).not.toBeChecked();
  } finally {
    await f.db.close();
  }
});
