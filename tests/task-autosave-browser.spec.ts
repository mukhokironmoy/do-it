import { expect, test } from "@playwright/test";
import { database, owner } from "./database";
import { connectBrowser } from "./browser-transport";

test("autosave serializes newer input and gates closing until confirmed", async ({
  page,
}) => {
  const db = await database();
  try {
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    for (const [index, kind] of ["board", "regular", "ordinary"].entries())
      await db.rpc(owner, {
        request_id: ids[index],
        item_kind: kind,
        parent: ids[index - 1] ?? null,
        title: ["Work", "Inbox", "Write"][index],
      });
    await connectBrowser(page, db);
    await page.goto("/boards");
    await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "Write", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent = new Promise<void>((resolve) => {
      started = resolve;
    });
    let first = true;
    const edits: { revision: number; description: string }[] = [];
    await page.route("**/rpc/change_task", async (route) => {
      const input = route.request().postDataJSON().input;
      if (input.action === "edit") {
        edits.push(input);
        if (first) {
          first = false;
          started();
          await gate;
        }
      }
      await route.fallback();
    });
    await dialog.getByLabel("Description", { exact: true }).fill("First draft");
    await sent;
    await expect(
      dialog.getByRole("button", { name: "Complete Task", exact: true }),
    ).toBeDisabled();
    await dialog
      .getByLabel("Description", { exact: true })
      .fill("Latest draft");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeVisible();
    release();
    await expect(dialog).toHaveCount(0);
    expect(edits.map((edit) => edit.description)).toEqual([
      "First draft",
      "Latest draft",
    ]);
    expect(edits[1].revision).toBe(edits[0].revision + 1);
    await page.getByRole("button", { name: "Write", exact: true }).click();
    await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue(
      "Latest draft",
    );
    await dialog.getByLabel("Title", { exact: true }).fill("   ");
    await expect(
      dialog.getByText("Enter a task title.", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Complete Task", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeVisible();
    expect(edits).toHaveLength(2);
  } finally {
    await db.close();
  }
});
