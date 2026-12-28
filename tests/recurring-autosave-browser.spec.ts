import { expect, test } from "@playwright/test";
import { owner } from "./database";
import { rotationFixture } from "./rotation-fixture";
import { connectBrowser } from "./browser-transport";
import type { Item, TaskDetails } from "../src/api";

test("recurrence autosave retries its exact occurrence and keeps newer input after reload", async ({
  page,
}) => {
  const f = await rotationFixture(["A"], [0]);
  try {
    const list = ((await f.db.rpc(owner)) as Item[]).find(
      (item) => item.id === f.lists[0],
    )!;
    await f.db.rpc(
      owner,
      {
        action: "daily_list",
        id: list.id,
        revision: list.revision,
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    await connectBrowser(page, f.db);
    await page.goto("/boards");
    await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const requests: {
      request_id: string;
      revision: number;
      occurrence_id: string;
    }[] = [];
    let committed: TaskDetails | undefined;
    await page.route("**/rpc/change_task", async (route) => {
      const input = route.request().postDataJSON().input;
      if (input.action === "edit") {
        requests.push(input);
        if (!committed) {
          committed = (await f.db.rpc(
            owner,
            input,
            "change_task",
          )) as TaskDetails;
          return route.abort();
        }
      }
      await route.fallback();
    });
    await page.getByRole("button", { name: "A1", exact: true }).click();
    const editor = page.getByRole("dialog", {
      name: "Task details",
      exact: true,
    });
    await editor
      .getByLabel("Recurrence", { exact: true })
      .selectOption("mandatory");
    await expect(editor.getByRole("alert")).toContainText("Save unconfirmed");
    await editor
      .getByLabel("Description", { exact: true })
      .fill("Retained newer input");
    page.once("dialog", (prompt) => prompt.accept());
    await page.reload();
    await page.getByRole("button", { name: "A1", exact: true }).click();
    await expect(editor.getByLabel("Description", { exact: true })).toHaveValue(
      "Retained newer input",
    );
    await expect(editor.getByRole("alert")).toContainText(
      "Recovered an unconfirmed save",
    );
    await editor
      .getByRole("button", { name: "Retry save", exact: true })
      .click();
    await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
    expect(requests).toHaveLength(3);
    expect(requests[0]).toEqual(requests[1]);
    expect(requests[2].occurrence_id).toBe(committed!.occurrence_id);
    const saved = (await f.db.rpc(
      owner,
      { id: committed!.id },
      "task_details",
    )) as TaskDetails;
    expect(saved.occurrence_id).toBe(committed!.occurrence_id);
    expect(saved.description).toBe("Retained newer input");
    expect(saved.recurrence).toBe("mandatory");
    expect(saved.revision).toBe(committed!.revision + 1);
  } finally {
    await f.db.close();
  }
});
