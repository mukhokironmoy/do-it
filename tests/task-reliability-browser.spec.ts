import { expect, test, type Page } from "@playwright/test";
import { database, owner } from "./database";
import { connectBrowser } from "./browser-transport";
import type { TaskDetails } from "../src/api";

async function workspace(page: Page) {
  const db = await database();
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
  return { db, ids };
}
test("lost autosave response retries the immutable request before saving newer edits", async ({
  page,
}) => {
  const { db, ids } = await workspace(page);
  try {
    let drop = true;
    const requests: {
      request_id: string;
      description: string;
      revision: number;
    }[] = [];
    await page.route("**/rpc/change_task", async (route) => {
      const input = route.request().postDataJSON().input;
      if (input.action === "edit") {
        requests.push(input);
        if (drop) {
          drop = false;
          await db.rpc(owner, input, "change_task");
          return route.abort();
        }
      }
      await route.fallback();
    });
    await page.getByRole("button", { name: "Write", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await dialog.getByLabel("Description", { exact: true }).fill("First");
    await expect(dialog.getByRole("alert")).toContainText("Save unconfirmed");
    await dialog.getByLabel("Description", { exact: true }).fill("Newer");
    await dialog
      .getByRole("button", { name: "Retry save", exact: true })
      .click();
    await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
    expect(requests.map((input) => input.description)).toEqual([
      "First",
      "First",
      "Newer",
    ]);
    expect(requests[0].request_id).toBe(requests[1].request_id);
    expect(requests[2].revision).toBe(requests[0].revision + 1);
    const current = (await db.rpc(
      owner,
      { id: ids[2] },
      "task_details",
    )) as TaskDetails;
    expect(current.description).toBe("Newer");
    expect(current.revision).toBe(requests[0].revision + 2);
  } finally {
    await db.close();
  }
});

test("invalid windows never save and dirty input survives navigation and reload", async ({
  page,
}) => {
  const { db } = await workspace(page);
  try {
    await page.getByRole("button", { name: "Write", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    const edits: unknown[] = [];
    page.on("request", (request) => {
      if (
        request.url().endsWith("/rpc/change_task") &&
        request.postDataJSON().input.action === "edit"
      )
        edits.push(request.postDataJSON());
    });
    await dialog
      .getByLabel("Scheduled date", { exact: true })
      .fill("2026-12-28");
    await expect(dialog.getByRole("alert")).toContainText(
      "complete commitment window",
    );
    await dialog.getByLabel("Scheduled start", { exact: true }).fill("11:00");
    await dialog.getByLabel("Scheduled end", { exact: true }).fill("10:00");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeVisible();
    page.once("dialog", (prompt) => prompt.accept());
    await page.reload();
    await page.getByRole("button", { name: "Write", exact: true }).click();
    await expect(
      dialog.getByLabel("Scheduled start", { exact: true }),
    ).toHaveValue("11:00");
    await expect(
      dialog.getByLabel("Scheduled end", { exact: true }),
    ).toHaveValue("10:00");
    expect(edits).toHaveLength(0);
    await dialog.getByLabel("Scheduled end", { exact: true }).fill("12:00");
    await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
    expect(edits).toHaveLength(1);
  } finally {
    await db.close();
  }
});

test("two editors keep unsent input on refetch and require explicit conflict recovery", async ({
  page,
  context,
}) => {
  const { db } = await workspace(page);
  const other = await context.newPage();
  try {
    await connectBrowser(other, db);
    await other.goto("/boards");
    for (const view of [page, other])
      await view.getByRole("button", { name: "Write", exact: true }).click();
    const first = page.getByRole("dialog", { name: "Task details" });
    const second = other.getByRole("dialog", { name: "Task details" });
    await first.getByLabel("Description", { exact: true }).fill("First view");
    await expect(first.getByText("Saved", { exact: true })).toBeVisible();
    await second.getByLabel("Description", { exact: true }).fill("Second view");
    await expect(second.getByRole("alert")).toContainText("Conflict");
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(second.getByLabel("Description", { exact: true })).toHaveValue(
      "Second view",
    );
    other.once("dialog", (prompt) => prompt.dismiss());
    await second
      .getByRole("button", {
        name: "Load current revision and keep input",
        exact: true,
      })
      .click();
    await expect(second.getByRole("alert")).toContainText("Conflict");
    other.once("dialog", (prompt) => prompt.accept());
    await second
      .getByRole("button", {
        name: "Load current revision and keep input",
        exact: true,
      })
      .click();
    await expect(second.getByText("Saved", { exact: true })).toBeVisible();
    await first.getByRole("button", { name: "Close", exact: true }).click();
    await page.reload();
    await page.getByRole("button", { name: "Write", exact: true }).click();
    await expect(first.getByLabel("Description", { exact: true })).toHaveValue(
      "Second view",
    );
  } finally {
    await other.close();
    await db.close();
  }
});

test("capture from either end shares one request after a lost response", async ({
  page,
}) => {
  const { db } = await workspace(page);
  try {
    let drop = true;
    const requests: string[] = [];
    await page.route("**/rpc/capture", async (route) => {
      const input = route.request().postDataJSON();
      requests.push(input.request_id);
      if (drop) {
        drop = false;
        await db.rpc(owner, input);
        return route.abort();
      }
      await route.fallback();
    });
    const top = page.getByLabel("Task at top of Inbox", { exact: true });
    await top.fill("Capture once");
    await top.press("Enter");
    await expect(
      page.getByRole("button", { name: "Retry top capture", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(top).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "Capture once", exact: true }),
    ).toHaveCount(1);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toBe(requests[1]);
  } finally {
    await db.close();
  }
});

test("independent five-second Undo keeps failed recovery beyond the timer", async ({
  page,
}) => {
  const { db, ids } = await workspace(page);
  try {
    await db.rpc(owner, {
      request_id: crypto.randomUUID(),
      item_kind: "ordinary",
      parent: ids[1],
      title: "Read",
    });
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Read", exact: true }),
    ).toBeVisible();
    await page.clock.install({ time: new Date("2026-12-28T10:00:00") });
    await page.clock.pauseAt(new Date("2026-12-28T10:00:01"));
    for (const [index, title] of ["Write", "Read"].entries()) {
      await page
        .getByRole("button", { name: "Complete " + title, exact: true })
        .click();
      await expect(
        page
          .locator(".completion-toasts")
          .getByRole("button", { name: "Undo", exact: true }),
      ).toHaveCount(index + 1);
    }
    const toasts = page.locator(".completion-toasts");
    await expect(
      toasts.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveCount(2);
    await page.clock.runFor(4999);
    await expect(
      toasts.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveCount(2);
    let fail = true;
    await page.route("**/rpc/change_task", async (route) => {
      if (route.request().postDataJSON().input.action === "undo" && fail)
        return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      await route.fallback();
    });
    const failed = page.waitForResponse(
      (response) =>
        response.url().endsWith("/rpc/change_task") &&
        response.status() === 503,
    );
    await toasts
      .getByRole("button", { name: "Undo", exact: true })
      .first()
      .click();
    await failed;
    await page.clock.runFor(1);
    await expect(toasts.getByRole("alert")).toContainText("Undo unconfirmed");
    await expect(
      toasts.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveCount(1);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(
      toasts.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveCount(1);
    await page.reload();
    await expect(toasts.getByRole("alert")).toContainText("Undo unconfirmed");
    await page.getByRole("link", { name: "Boards", exact: true }).click();
    fail = false;
    await toasts.getByRole("button", { name: "Undo", exact: true }).click();
    await expect
      .poll(async () => {
        await page.clock.runFor(1);
        return page.getByRole("button", { name: "Write", exact: true }).count();
      })
      .toBe(1);
    await expect(
      page.getByRole("button", { name: "Read", exact: true }),
    ).toHaveCount(0);
  } finally {
    await db.close();
  }
});
