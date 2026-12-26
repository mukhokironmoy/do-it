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
    // A second session may edit a newly captured Task before a lost creation
    // response is retried. Replay must still acknowledge that original capture.
    await expect(
      db.rpc(owner, {
        request_id: ids[2],
        item_kind: "ordinary",
        parent: ids[1],
        title: "Read",
      }),
    ).resolves.toMatchObject({ id: ids[2] });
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
    expect(task.available_labels).toMatchObject(edit.labels);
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

test("stale Task saves cannot overwrite a shared label color", async () => {
  const db = await database();
  try {
    const ids = Array.from({ length: 4 }, () => crypto.randomUUID());
    for (let i = 0; i < 4; i++)
      await db.rpc(owner, {
        request_id: ids[i],
        item_kind: i === 0 ? "board" : i === 1 ? "regular" : "ordinary",
        parent: i === 0 ? null : i === 1 ? ids[0] : ids[1],
        title: ["Work", "Inbox", "First", "Second"][i],
      });
    const read = (id: string) =>
      db.rpc(owner, { id }, "task_details") as Promise<TaskDetails>;
    const save = (task: TaskDetails) =>
      db.rpc(
        owner,
        {
          id: task.id,
          request_id: crypto.randomUUID(),
          action: "edit",
          revision: task.revision,
          title: task.title,
          description: task.description,
          priority: task.priority,
          checklist: task.checklist,
          labels: task.labels,
        },
        "change_task",
      );
    let first = await read(ids[2]);
    await save({ ...first, labels: [{ name: "Focus", color: "#0000ff" }] });
    let second = await read(ids[3]);
    await save({ ...second, labels: [{ name: "Focus", color: "#0000ff" }] });
    second = await read(ids[3]);
    first = await read(ids[2]);
    await save({
      ...first,
      labels: first.labels.map((l) => ({ ...l, color: "#ff0000" })),
    });
    await expect(
      save({ ...second, description: "Keep this draft" }),
    ).rejects.toThrow(/Conflict.*label/);
    expect(await read(ids[3])).toMatchObject({
      description: "",
      labels: [{ name: "Focus", color: "#ff0000" }],
    });
  } finally {
    await db.close();
  }
});
