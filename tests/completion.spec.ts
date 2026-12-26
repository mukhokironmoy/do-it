import { test, expect } from "@playwright/test";
import { database, owner, foreign } from "./database";
import type { TaskDetails, Item } from "../src/api";
type Result = TaskDetails & {
  completion: { id: string; title: string; instant: string };
};

test("ordinary details persist, incomplete parents are rejected, exact Undo preserves progress", async () => {
  const db = await database();
  try {
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    for (let i = 0; i < 3; i++)
      await db.rpc(owner, {
        request_id: ids[i],
        item_kind: ["board", "regular", "ordinary"][i],
        parent: ids[i - 1] ?? null,
        title: ["Work", "Inbox", "Read"][i],
      });
    const details = () =>
      db.rpc(owner, { id: ids[2] }, "task_details") as Promise<Result>;
    const change = (
      args: Record<string, unknown>,
      user: string | null = owner,
    ) =>
      db.rpc(
        user,
        { request_id: crypto.randomUUID(), id: ids[2], ...args },
        "change_task",
      ) as Promise<Result>;
    let task = await details();
    const edit = {
      action: "edit",
      revision: task.revision,
      title: "Read chapter",
      description: "Take notes",
      priority: 8,
      labels: [{ name: "Study", color: "#008080" }],
      checklist: [{ id: crypto.randomUUID(), title: "Notes", checked: false }],
    };
    await change(edit);
    task = await details();
    expect(task).toMatchObject({
      title: "Read chapter",
      description: "Take notes",
      priority: 8,
      labels: edit.labels,
      checklist: edit.checklist,
    });
    await expect(change({ ...edit, title: "Stale" })).rejects.toThrow(
      /conflict/i,
    );
    await expect(
      change({ action: "complete", revision: task.revision }),
    ).rejects.toThrow(/checklist/i);
    const failedRequest = {
      request_id: crypto.randomUUID(),
      ...edit,
      revision: task.revision,
      labels: [{ name: "Bad", color: "invalid" }],
    };
    await expect(change(failedRequest)).rejects.toThrow();
    expect(await details()).toEqual(task);
    // A rolled-back failure must not consume its stable request identity.
    await change({ ...failedRequest, labels: edit.labels });
    task = await details();
    expect(task.available_labels).toEqual(edit.labels);
    for (const user of [foreign, null]) {
      await expect(
        db.rpc(user, { id: ids[2] }, "task_details"),
      ).rejects.toThrow();
      await expect(
        change({ action: "complete", revision: task.revision }, user),
      ).rejects.toThrow();
    }
    await change({
      ...edit,
      revision: task.revision,
      checklist: [{ ...edit.checklist[0], checked: true }],
    });
    task = await details();
    expect(((await db.rpc(owner)) as Item[]).some((i) => i.id === ids[2])).toBe(
      true,
    );
    const request = {
      request_id: crypto.randomUUID(),
      action: "complete",
      revision: task.revision,
    };
    const [first, retry] = await Promise.all([
      change(request),
      change(request),
    ]);
    expect(retry).toEqual(first);
    await expect(change({ ...request, action: "edit" })).rejects.toThrow(
      /Request already used/,
    );
    await expect(
      change({ action: "complete", revision: task.revision }),
    ).rejects.toThrow();
    expect(((await db.rpc(owner)) as Item[]).some((i) => i.id === ids[2])).toBe(
      false,
    );
    expect(first.completion).toMatchObject({
      title: "Read chapter",
      board: "Work",
      list: "Inbox",
      board_id: ids[0],
      list_id: ids[1],
      type: "ordinary",
      local_date: new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
      }).format(new Date()),
      assignment_id: null,
    });
    expect(Date.parse(first.completion.instant)).toBeGreaterThan(0);
    const undo = {
      request_id: crypto.randomUUID(),
      action: "undo",
      completion_id: first.completion.id,
    };
    await change(undo);
    await change(undo);
    task = await details();
    expect(task.checklist).toEqual([{ ...edit.checklist[0], checked: true }]);
    const race = await Promise.allSettled([
      change({ action: "complete", revision: task.revision }),
      change({ action: "complete", revision: task.revision }),
    ]);
    expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(race.filter((r) => r.status === "rejected")).toHaveLength(1);
    const second = await details();
    expect(second.completion.id).not.toBe(first.completion.id);
    await expect(
      change({ action: "undo", completion_id: first.completion.id }),
    ).rejects.toThrow();
    expect((await details()).completion.id).toBe(second.completion.id);
  } finally {
    await db.close();
  }
});
