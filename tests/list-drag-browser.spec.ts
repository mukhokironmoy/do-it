import { expect, test } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";

test("List pointer reorder persists and left/right settings provide keyboard alternatives", async ({
  page,
}) => {
  const f = await rotationFixture(["A", "B", "C"], [0]);
  try {
    await connectBrowser(page, f.db);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/boards");
    await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const handle = page.getByRole("button", {
      name: "Drag List C",
      exact: true,
    });
    await expect(handle).toBeVisible();
    const start = (await handle.boundingBox())!;
    const end = (await page
      .getByRole("heading", { name: "A", exact: true })
      .boundingBox())!;
    await page.mouse.move(
      start.x + start.width / 2,
      start.y + start.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(end.x + 10, end.y + 10, { steps: 3 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator("section[aria-labelledby] h2")).toHaveText([
      "A",
      "B",
      "C",
    ]);
    await page.mouse.move(
      start.x + start.width / 2,
      start.y + start.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(end.x + 10, end.y + 10, { steps: 8 });
    await page.mouse.up();
    const headings = page.locator("section[aria-labelledby] h2");
    await expect(headings).toHaveText(["C", "A", "B"]);
    await page.reload();
    await expect(headings).toHaveText(["C", "A", "B"]);
    for (const [action, expected] of [
      ["Move right", ["A", "C", "B"]],
      ["Move left", ["C", "A", "B"]],
    ] as const) {
      await page
        .getByRole("button", { name: "Organize C", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      const settings = page.getByRole("dialog", {
        name: "Organize C",
        exact: true,
      });
      await settings.getByRole("button", { name: action, exact: true }).click();
      await settings
        .getByRole("button", { name: "Save organization", exact: true })
        .click();
      await expect(settings).toHaveCount(0);
      await expect(headings).toHaveText([...expected]);
    }
    await page.getByRole("button", { name: "A1", exact: true }).click();
    const editor = page.getByRole("dialog", {
      name: "Task details",
      exact: true,
    });
    for (const title of ["First subtask", "Second subtask"]) {
      await editor.getByLabel("Checklist item", { exact: true }).fill(title);
      await editor
        .getByRole("button", { name: "Add checklist item", exact: true })
        .click();
    }
    await expect(
      editor.getByText("0/2 subtasks complete", { exact: true }),
    ).toBeVisible();
    await editor
      .getByRole("checkbox", { name: "First subtask", exact: true })
      .check();
    await expect(
      editor.getByText("1/2 subtasks complete", { exact: true }),
    ).toBeVisible();
    await editor
      .getByRole("checkbox", { name: "Second subtask", exact: true })
      .check();
    await expect(
      editor.getByText("2/2 subtasks complete", { exact: true }),
    ).toBeVisible();
    await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
    await expect(editor).toBeVisible();
  } finally {
    await f.db.close();
  }
});
