import { test, expect } from "@playwright/test";
import { owner, foreign } from "./database";
import { rotationFixture } from "./rotation-fixture";
import type { Item, TaskDetails } from "../src/api";

test("deletion previews descendants, rejects stale confirmation and retries atomically", async () => {
  const f = await rotationFixture();
  try {
    const state = await f.call({ action: "ensure" });
    const a = state.plan!.assignments.find((a) => a.task.title === "A1")!;
    const b = state.plan!.assignments.find((a) => a.task.title === "B1")!;
    await f.complete(a.task_id);
    await f.complete(b.task_id);
    const manage = (
      input: Record<string, unknown>,
      user: string | null = owner,
    ) => f.db.rpc(user, input, "manage_data");
    const preview = (await manage({ action: "preview", id: f.lists[0] })) as {
      revision: number;
    };
    expect(preview).toMatchObject({
      lists: 1,
      tasks: 3,
      completions: 1,
      assignments: 1,
    });
    const before = await f.call({ action: "read" });
    const deletion = {
      action: "delete",
      id: f.lists[0],
      revision: preview.revision,
      request_id: crypto.randomUUID(),
    };
    await expect(manage(deletion)).rejects.toThrow(/Confirm/);
    for (const user of [foreign, null])
      await expect(
        manage({ ...deletion, confirmed: true }, user),
      ).rejects.toThrow();
    expect(await f.call({ action: "read" })).toEqual(before);
    await f.capture("ordinary", "A4", f.lists[0]);
    await expect(manage({ ...deletion, confirmed: true })).rejects.toThrow(
      /Conflict/,
    );
    const fresh = (await manage({ action: "preview", id: f.lists[0] })) as {
      revision: number;
    };
    const input = {
      ...deletion,
      confirmed: true,
      revision: fresh.revision,
      impact: fresh,
    };
    await f.db.failDeletion(true);
    const beforeFailure = await f.call({ action: "read" });
    await expect(manage(input)).rejects.toThrow(/Injected storage failure/);
    expect(await f.call({ action: "read" })).toEqual(beforeFailure);
    expect(await manage({ action: "preview", id: f.lists[0] })).toEqual(fresh);
    await f.db.failDeletion(false);
    const saved = await manage(input);
    expect(await manage(input)).toEqual(saved);
    await expect(manage({ ...input, id: f.board })).rejects.toThrow(
      /Request already used/,
    );
    await expect(
      f.db.rpc(owner, { id: a.task_id }, "task_details"),
    ).rejects.toThrow();
    const after = await f.call({ action: "read" });
    expect(after.mappings.some((m) => m.list_id === f.lists[0])).toBe(false);
    expect(after.templates[0].blocks[0].list_order).toEqual(f.lists.slice(1));
    expect(after.plan!.assignments.map((a) => a.task.title)).toEqual([
      "B1",
      "C1",
    ]);
    expect(after.plan!.assignments[0].task.completion).toMatchObject({
      title: "B1",
    });
    expect((await f.call({ action: "ensure" })).plan).toEqual(after.plan);
    const refreshed = await f.change({ action: "refresh" });
    expect(refreshed.plan!.assignments.map((a) => a.task.title)).toContain(
      "B2",
    );
    expect(await f.change({ action: "refresh" })).toMatchObject({
      plan: refreshed.plan,
    });
  } finally {
    await f.db.close();
  }
});

for (const kind of ["task", "list", "board"]) {
  test(`permanent ${kind} deletion removes recurring history and schedule references while preserving unrelated history`, async () => {
    const f = await rotationFixture(["A"], [2]);
    try {
      await f.db.rpc(
        owner,
        {
          id: f.lists[0],
          action: "daily_list",
          list_type: "daily",
          allowance: 2,
          boundary: "wrap",
          revision: 0,
          request_id: crypto.randomUUID(),
        },
        "organize",
      );
      const plan = await f.call({ action: "ensure" });
      const taskId = plan.plan!.assignments[0].task_id;
      await f.complete(taskId);
      const otherBoard = await f.capture("board", "Unrelated");
      const otherList = await f.capture("regular", "Keep", otherBoard);
      const otherTask = await f.capture(
        "ordinary",
        "Unrelated completion",
        otherList,
      );
      await f.complete(otherTask);
      const unrelated = await f.db.rpc(
        owner,
        { id: otherTask },
        "task_details",
      );
      const dated = await f.capture("ordinary", "Appointment", otherList);
      await f.db.rpc(
        owner,
        {
          id: dated,
          revision: 0,
          action: "edit",
          title: "Appointment",
          priority: 0,
          labels: [],
          checklist: [],
          deadline: "2026-12-21",
          request_id: crypto.randomUUID(),
        },
        "change_task",
      );
      const id =
        kind === "task" ? taskId : kind === "list" ? f.lists[0] : f.board;
      const preview = (await f.db.rpc(
        owner,
        { action: "preview", id },
        "manage_data",
      )) as { revision: number };
      expect(preview).toMatchObject({
        tasks: kind === "task" ? 1 : 3,
        lists: kind === "task" ? 0 : 1,
        completions: 1,
        occurrences: expect.any(Number),
      });
      await f.db.rpc(
        owner,
        {
          action: "delete",
          id,
          revision: preview.revision,
          impact: preview,
          confirmed: true,
          request_id: crypto.randomUUID(),
        },
        "manage_data",
      );
      await expect(
        f.db.rpc(owner, { id: taskId }, "task_details"),
      ).rejects.toThrow(/unavailable/);
      expect(await f.db.rpc(owner, { id: otherTask }, "task_details")).toEqual(
        unrelated,
      );
      const state = await f.call({ action: "read" });
      expect(state.plan!.assignments.some((a) => a.task_id === taskId)).toBe(
        false,
      );
      expect(state.schedule.map((s) => s.task.id)).toContain(dated);
      const datePreview = (await f.db.rpc(
        owner,
        { action: "preview", id: dated },
        "manage_data",
      )) as { revision: number };
      await f.db.rpc(
        owner,
        {
          action: "delete",
          id: dated,
          revision: datePreview.revision,
          impact: datePreview,
          confirmed: true,
          request_id: crypto.randomUUID(),
        },
        "manage_data",
      );
      expect((await f.call({ action: "read" })).schedule).toEqual([]);
      expect(await f.db.rpc(owner, { id: otherTask }, "task_details")).toEqual(
        unrelated,
      );
    } finally {
      await f.db.close();
    }
  });
}

test("cross-type moves preserve metadata, progress and historical origin and refresh incompatible work", async () => {
  const f = await rotationFixture(["A", "B", "C"], [2]);
  try {
    const read = (id: string) =>
      f.db.rpc(owner, { id }, "task_details") as Promise<TaskDetails>;
    const organize = async (id: string, extra: Record<string, unknown>) => {
      const item = ((await f.db.rpc(owner)) as Item[]).find(
        (i) => i.id === id,
      )!;
      return f.db.rpc(
        owner,
        {
          id,
          revision: item.revision,
          request_id: crypto.randomUUID(),
          ...extra,
        },
        "organize",
      );
    };
    for (const id of f.lists.slice(1))
      await organize(id, {
        action: "daily_list",
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
      });
    const state = await f.call({ action: "ensure" });
    const taskId = ((await f.db.rpc(owner)) as Item[]).find(
      (i) => i.title === "A1",
    )!.id;
    const check = { id: crypto.randomUUID(), title: "Step", checked: true };
    let task = await read(taskId);
    await f.db.rpc(
      owner,
      {
        action: "edit",
        id: taskId,
        revision: task.revision,
        request_id: crypto.randomUUID(),
        title: task.title,
        description: "Keep this",
        priority: 8,
        checklist: [check],
        labels: [{ name: "Focus", color: "#123456" }],
        deadline: "2026-12-22",
        due_time: "12:00",
        scheduled_date: "2026-12-21",
        scheduled_start: "09:00",
        scheduled_end: "10:00",
      },
      "change_task",
    );
    task = await read(taskId);
    await expect(organize(taskId, { parent: f.lists[1] })).rejects.toThrow(
      /Confirm loss of dates/,
    );
    expect(await read(taskId)).toEqual(task);
    // A failed organization request leaves dates and ordinary behavior intact.
    await expect(
      organize(taskId, {
        parent: f.lists[1],
        confirm_date_loss: true,
        title: "Invalid Task rename",
      }),
    ).rejects.toThrow();
    expect(await read(taskId)).toEqual(task);
    await organize(taskId, { parent: f.lists[1], confirm_date_loss: true });
    task = await read(taskId);
    expect(task).toMatchObject({
      recurrence: "rotational",
      deadline: null,
      scheduled_date: null,
      due_time: null,
      scheduled_start: null,
      scheduled_end: null,
      description: "Keep this",
      priority: 8,
      checklist: [check],
      labels: [{ name: "Focus" }],
    });
    await f.db.rpc(
      owner,
      {
        action: "recurrence",
        id: taskId,
        revision: task.revision,
        request_id: crypto.randomUUID(),
        recurrence: "mandatory",
      },
      "change_task",
    );
    task = await read(taskId);
    const occurrence = task.occurrence_id;
    await organize(taskId, { parent: f.lists[2] });
    expect(await read(taskId)).toMatchObject({
      recurrence: "mandatory",
      occurrence_id: occurrence,
      checklist: [check],
    });
    const completionId = await f.complete(taskId);
    const completed = (await read(taskId)).completion;
    expect(completed).toMatchObject({
      id: completionId,
      list_id: f.lists[2],
      board_id: f.board,
      type: "mandatory",
    });
    await expect(organize(taskId, { parent: f.lists[0] })).rejects.toThrow(
      /Confirm loss of recurrence/,
    );
    expect((await read(taskId)).completion).toEqual(completed);
    await organize(taskId, {
      parent: f.lists[0],
      confirm_recurrence_loss: true,
    });
    expect(await read(taskId)).toMatchObject({
      recurrence: null,
      checklist: [check],
      completion: completed,
    });
    const pending = state.plan!.assignments[0].task_id;
    await f.change({ action: "map", list_id: f.lists[2], category: null });
    await organize(pending, { parent: f.lists[2] });
    const before = await f.call({ action: "read" });
    const placement = before.plan!.assignments.find(
      (a) => a.task_id === pending,
    )!;
    expect(placement.disposition).toBe("active");
    const refreshed = await f.change({ action: "refresh" });
    expect(
      refreshed.plan!.assignments.find((a) => a.task_id === pending),
    ).toMatchObject({ disposition: "postponed", block_id: null });
  } finally {
    await f.db.close();
  }
});

test("deleting an original Board removes affected completed assignments after a whole List moves away", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    const plan = await f.call({ action: "ensure" });
    const taskId = plan.plan!.assignments[0].task_id;
    await f.complete(taskId);
    const destination = await f.capture("board", "Destination");
    await f.db.rpc(
      owner,
      {
        id: f.lists[0],
        parent: destination,
        revision: 0,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const preview = (await f.db.rpc(
      owner,
      { action: "preview", id: f.board },
      "manage_data",
    )) as { revision: number };
    expect(preview).toMatchObject({
      lists: 0,
      tasks: 0,
      completions: 1,
      assignments: 1,
    });
    await f.db.rpc(
      owner,
      {
        action: "delete",
        id: f.board,
        revision: preview.revision,
        impact: preview,
        confirmed: true,
        request_id: crypto.randomUUID(),
      },
      "manage_data",
    );
    expect((await f.call({ action: "read" })).plan!.assignments).toEqual([]);
    expect(
      ((await f.db.rpc(owner)) as Item[]).some((i) => i.id === taskId),
    ).toBe(false);
    expect(
      ((await f.db.rpc(owner)) as Item[]).find((i) => i.id === f.lists[0]),
    ).toMatchObject({ parent_id: destination });
  } finally {
    await f.db.close();
  }
});

test("deleting a former source List preserves a moved Task's unrelated completion and exact Undo", async () => {
  const f = await rotationFixture(["A", "B"], [1]);
  try {
    const state = await f.call({ action: "ensure" });
    const taskId = state.plan!.assignments[0].task_id;
    const task = (await f.db.rpc(
      owner,
      { id: taskId },
      "task_details",
    )) as TaskDetails;
    await f.db.rpc(
      owner,
      {
        id: taskId,
        parent: f.lists[1],
        revision: task.revision,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const completionId = await f.complete(taskId);
    const completed = (await f.db.rpc(
      owner,
      { id: taskId },
      "task_details",
    )) as TaskDetails;
    expect(completed.completion).toMatchObject({
      id: completionId,
      list_id: f.lists[1],
      assignment_id: expect.any(String),
    });
    const preview = (await f.db.rpc(
      owner,
      { action: "preview", id: f.lists[0] },
      "manage_data",
    )) as { revision: number };
    expect(preview).toMatchObject({ tasks: 2, completions: 0, assignments: 1 });
    await f.db.rpc(
      owner,
      {
        action: "delete",
        id: f.lists[0],
        revision: preview.revision,
        impact: preview,
        confirmed: true,
        request_id: crypto.randomUUID(),
      },
      "manage_data",
    );
    const after = (await f.db.rpc(
      owner,
      { id: taskId },
      "task_details",
    )) as TaskDetails;
    expect(after.completion).toEqual({
      ...completed.completion,
      assignment_id: null,
    });
    expect((await f.call({ action: "read" })).plan!.assignments).toEqual([]);
    await f.undo(taskId, completionId);
    expect(await f.db.rpc(owner, { id: taskId }, "task_details")).toMatchObject(
      { parent_id: f.lists[1], completion: null },
    );
    expect(
      ((await f.db.rpc(owner)) as Item[]).some((i) => i.id === taskId),
    ).toBe(true);
  } finally {
    await f.db.close();
  }
});
