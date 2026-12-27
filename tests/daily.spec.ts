import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { owner } from "./database";
import { foreign } from "./database";
import type { TaskDetails } from "../src/api";

test("recurrence conversions retain progress, replace pending occurrences and cannot complete twice today", async () => {
  const f = await rotationFixture(["Exercise"], [2]);
  try {
    const read = async (id: string) =>
      f.db.rpc(owner, { id }, "task_details") as Promise<TaskDetails>;
    let task = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.title === "Exercise1",
    )!;
    const check = { id: crypto.randomUUID(), title: "Warm up", checked: true };
    await f.db.rpc(
      owner,
      {
        id: task.id,
        action: "edit",
        revision: task.revision,
        title: task.title,
        description: "Keep notes",
        priority: 4,
        checklist: [check],
        labels: [],
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    const list = f.lists[0];
    await f.db.rpc(
      owner,
      {
        id: list,
        action: "daily_list",
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
        revision: 0,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    task = await read(task.id);
    expect(task.checklist).toEqual([check]);
    await f.call({ action: "ensure" });
    for (const recurrence of ["mandatory", "rotational"]) {
      await f.db.rpc(
        owner,
        {
          id: task.id,
          action: "recurrence",
          recurrence,
          revision: task.revision,
          request_id: crypto.randomUUID(),
        },
        "change_task",
      );
      task = await read(task.id);
      const state = await f.change({ action: "refresh" });
      expect(
        state.plan!.assignments.find((a) => a.task_id === task.id)!.task
          .occurrence_id,
      ).toBe(task.occurrence_id);
      expect(task.checklist).toEqual([check]);
      expect(task).toMatchObject({ description: "Keep notes", priority: 4 });
    }
    expect(task).toMatchObject({ cycle: 0 });
    const completion = await f.complete(task.id);
    const currentList = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.id === list,
    )!;
    await f.db.rpc(
      owner,
      {
        id: list,
        action: "daily_list",
        list_type: "regular",
        allowance: 2,
        boundary: "wrap",
        revision: currentList.revision,
        confirm_recurrence_loss: true,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    task = await read(task.id);
    await expect(
      f.db.rpc(
        owner,
        {
          id: task.id,
          action: "complete",
          revision: task.revision,
          request_id: crypto.randomUUID(),
        },
        "change_task",
      ),
    ).rejects.toThrow();
    expect(
      (await f.change({ action: "refresh" })).plan!.assignments.filter(
        (a) => a.task_id === task.id,
      ),
    ).toHaveLength(1);
    expect(
      (await f.call({ action: "read" })).plan!.assignments.find(
        (a) => a.task_id === task.id,
      )!.task.completion,
    ).toBeTruthy();
    expect(task.checklist).toEqual([check]);
    await f.undo(task.id, completion);
    expect((await read(task.id)).completion).toBeNull();
    await f.complete(task.id);
    expect(
      (await f.call({ action: "read" })).plan!.assignments.find(
        (a) => a.task_id === task.id,
      )!.task.completion,
    ).toBeTruthy();
  } finally {
    await f.db.close();
  }
});

test("Refresh moves mandatory work out of a removed Block, and Undo restores recurring placement", async () => {
  const f = await rotationFixture(["Routine"], [2]);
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
    const task = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.title === "Routine1",
    )!;
    await f.db.rpc(
      owner,
      {
        id: task.id,
        action: "recurrence",
        recurrence: "mandatory",
        revision: task.revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    let state = await f.call({ action: "ensure" });
    const rotation = state.plan!.assignments.find(
      (a) => a.task.title === "Routine2",
    )!;
    const done = await f.complete(rotation.task_id);
    await f.change({ action: "edit_day", blocks: [] });
    state = await f.change({ action: "refresh" });
    const fallback = state.plan!.snapshot.blocks.find(
      (b) => b.name === "Dailies",
    )!;
    expect(fallback).toBeTruthy();
    expect(
      state.plan!.assignments.find((a) => a.task_id === task.id)!.block_id,
    ).toBe(fallback.id);
    await f.undo(rotation.task_id, done);
    state = await f.call({ action: "read" });
    expect(
      state.plan!.assignments.find((a) => a.task_id === rotation.task_id),
    ).toMatchObject({
      disposition: "postponed",
      block_id: null,
      task: { completion: null },
    });
  } finally {
    await f.db.close();
  }
});

test("List conversions require confirmation and Daily-to-Daily moves preserve recurrence and metadata", async () => {
  const f = await rotationFixture(["One", "Two", "Regular"], [2]);
  try {
    const workspace = () => f.db.rpc(owner) as Promise<TaskDetails[]>;
    const configure = async (
      id: string,
      list_type: string,
      confirm_recurrence_loss = false,
    ) => {
      const task = (await workspace()).find((t) => t.id === id)!;
      return f.db.rpc(
        owner,
        {
          id,
          action: "daily_list",
          list_type,
          allowance: 2,
          boundary: "wrap",
          confirm_recurrence_loss,
          revision: task.revision,
          request_id: crypto.randomUUID(),
        },
        "organize",
      );
    };
    for (const list of f.lists.slice(0, 2)) await configure(list, "daily");
    let task = (await workspace()).find((t) => t.title === "One1")!;
    await f.db.rpc(
      owner,
      {
        id: task.id,
        action: "recurrence",
        recurrence: "mandatory",
        revision: task.revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    task = (await workspace()).find((t) => t.id === task.id)!;
    const move = (parent: string, confirm_recurrence_loss = false) =>
      f.db.rpc(
        owner,
        {
          id: task.id,
          parent,
          revision: task.revision,
          request_id: crypto.randomUUID(),
          confirm_recurrence_loss,
        },
        "organize",
      );
    await move(f.lists[1]);
    task = (await workspace()).find((t) => t.id === task.id)!;
    expect(task).toMatchObject({
      recurrence: "mandatory",
      parent_id: f.lists[1],
      title: "One1",
    });
    await expect(move(f.lists[2])).rejects.toThrow(/Confirm.*recurrence/i);
    expect((await workspace()).find((t) => t.id === task.id)!.parent_id).toBe(
      f.lists[1],
    );
    await move(f.lists[2], true);
    task = (await workspace()).find((t) => t.id === task.id)!;
    expect(task.recurrence).toBeNull();
    await move(f.lists[0]);
    task = (await workspace()).find((t) => t.id === task.id)!;
    expect(task.recurrence).toBe("rotational");
    await expect(configure(f.lists[0], "regular")).rejects.toThrow(
      /Confirm.*recurrence/i,
    );
    await configure(f.lists[0], "regular", true);
    expect(
      (await workspace()).find((t) => t.id === task.id)!.recurrence,
    ).toBeNull();
    for (const user of [foreign, null]) {
      await expect(
        f.db.rpc(user, { id: task.id }, "task_details"),
      ).rejects.toThrow();
      await expect(
        f.db.rpc(
          user,
          {
            id: task.id,
            action: "complete",
            revision: task.revision,
            request_id: crypto.randomUUID(),
          },
          "change_task",
        ),
      ).rejects.toThrow();
    }
  } finally {
    await f.db.close();
  }
});

test("Daily Lists alternate across Blocks, share allowances, and carry postponed rotation first tomorrow", async () => {
  const f = await rotationFixture(["A", "B", "Regular"], [3, 3]);
  try {
    for (const id of f.lists.slice(0, 2))
      await f.db.rpc(
        owner,
        {
          id,
          action: "daily_list",
          list_type: "daily",
          allowance: 2,
          boundary: "wrap",
          revision: 0,
          request_id: crypto.randomUUID(),
        },
        "organize",
      );
    let state = await f.call({ action: "ensure" });
    expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A1",
      "B1",
      "A2",
      "B2",
      "Regular1",
      "Regular2",
    ]);
    const postponed = state.plan!.assignments[2];
    await f.change({ action: "remove", task_id: postponed.task_id });
    state = await f.change({ action: "refresh" });
    expect(state.plan!.assignments).toHaveLength(6);
    await f.db.setDate("2026-12-22");
    state = await f.call({ action: "ensure" });
    expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A2",
      "B1",
      "A1",
      "B2",
      "Regular1",
      "Regular2",
    ]);
    await f.change({ action: "override", template_id: null });
    state = await f.change({ action: "refresh" });
    // Existing saved work stays saved; a fresh blank date allocates no rotations.
    await f.db.setDate("2026-12-24");
    state = await f.call({ action: "ensure" });
    expect(state.plan!.assignments).toEqual([]);
  } finally {
    await f.db.close();
  }
});

test("direct Board completion races, retries and exact Undo preserve reusable occurrence progress", async () => {
  const f = await rotationFixture(["Exercise"], [2]);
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
    const tasks = (await f.db.rpc(owner)) as TaskDetails[];
    const id = tasks.find((t) => t.title === "Exercise1")!.id;
    const read = () =>
      f.db.rpc(owner, { id }, "task_details") as Promise<TaskDetails>;
    const change = (task: TaskDetails, input: Record<string, unknown>) =>
      f.db.rpc(
        owner,
        {
          id,
          date: task.occurrence_date,
          occurrence_id: task.occurrence_id,
          revision: task.revision,
          request_id: crypto.randomUUID(),
          ...input,
        },
        "change_task",
      ) as Promise<TaskDetails>;
    let task = await read();
    const checks = [
      { id: crypto.randomUUID(), title: "Warm up", checked: false },
    ];
    await change(task, {
      action: "edit",
      title: task.title,
      description: "",
      priority: 0,
      checklist: checks,
      labels: [],
    });
    task = await read();
    await expect(change(task, { action: "complete" })).rejects.toThrow(
      /checklist/,
    );
    // Unfinished rotational checklist progress survives a date change.
    await change(task, {
      action: "edit",
      title: task.title,
      description: "",
      priority: 0,
      checklist: [{ ...checks[0], checked: true }],
      labels: [],
    });
    task = await read();
    await f.db.setDate("2026-12-22");
    const next = await read();
    expect(next.occurrence_id).toBe(task.occurrence_id);
    expect(next.checklist[0].checked).toBe(true);
    const request = { action: "complete", request_id: crypto.randomUUID() };
    const [first, retry] = await Promise.all([
      change(next, request),
      change(next, request),
    ]);
    expect(retry).toEqual(first);
    expect(first.completion).toMatchObject({
      assignment_id: null,
      type: "rotational",
      local_date: "2026-12-22",
    });
    await expect(change(next, { action: "complete" })).rejects.toThrow();
    expect(
      ((await f.db.rpc(owner)) as TaskDetails[]).find((t) => t.id === id)
        ?.completion,
    ).toBeTruthy();
    await f.undo(id, first.completion!.id);
    task = await read();
    expect(task.checklist[0].checked).toBe(true);
    const race = await Promise.allSettled([
      change(task, { action: "complete" }),
      change(task, { action: "complete" }),
    ]);
    expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await f.db.setDate("2026-12-23");
    await expect(change(task, { action: "complete" })).rejects.toThrow(/date/i);
    // Complete the other definitions directly, committing the cycle without allocations.
    for (const other of ((await f.db.rpc(owner)) as TaskDetails[]).filter(
      (t) => t.kind === "ordinary" && t.id !== id,
    ))
      await f.complete(other.id);
    task = await read();
    expect(task.occurrence_id).not.toBe(next.occurrence_id);
    expect(task.checklist).toEqual(checks);
    expect((await f.call({ action: "read" })).plan).toBeNull();
  } finally {
    await f.db.close();
  }
});

test("mandatory fallback is unique on blank days and starts a fresh checklist tomorrow", async () => {
  const f = await rotationFixture(["Routine"], [0]);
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
    const definitions = ((await f.db.rpc(owner)) as TaskDetails[]).filter(
      (t) => t.kind === "ordinary",
    );
    for (const task of definitions)
      await f.db.rpc(
        owner,
        {
          id: task.id,
          action: "recurrence",
          recurrence: "mandatory",
          revision: task.revision,
          request_id: crypto.randomUUID(),
        },
        "change_task",
      );
    await f.change({ action: "map", list_id: f.lists[0], category: null });
    let state = await f.call({ action: "ensure" });
    expect(state.plan!.snapshot.blocks.map((b) => b.name)).toEqual([
      "Block 0",
      "Dailies",
    ]);
    expect(state.plan!.assignments).toHaveLength(3);
    state = await f.change({ action: "refresh" });
    expect(
      state.plan!.snapshot.blocks.filter((b) => b.name === "Dailies"),
    ).toHaveLength(1);
    await f.db.setDate("2026-12-24");
    state = await f.call({ action: "ensure" });
    expect(state.plan!.snapshot.blank).toBe(true);
    expect(state.plan!.snapshot.blocks.map((b) => b.name)).toEqual(["Dailies"]);
    const task = state.plan!.assignments[0].task;
    const checked = [
      { id: crypto.randomUUID(), title: "Stretch", checked: true },
    ];
    await f.db.rpc(
      owner,
      {
        id: task.id,
        action: "edit",
        date: task.occurrence_date,
        occurrence_id: task.occurrence_id,
        revision: task.revision,
        title: task.title,
        description: "",
        priority: 0,
        labels: [],
        checklist: checked,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    await f.complete(task.id);
    await f.db.setDate("2026-12-25");
    state = await f.call({ action: "ensure" });
    const fresh = state.plan!.assignments.find(
      (a) => a.task_id === task.id,
    )!.task;
    expect(fresh.occurrence_id).not.toBe(task.occurrence_id);
    expect(fresh.checklist).toEqual([{ ...checked[0], checked: false }]);
    expect(fresh.completion).toBeNull();
    expect(
      (
        await f.call({ action: "read", date: "2026-12-24" })
      ).plan!.assignments.find((a) => a.task_id === task.id)!.task.completion,
    ).toBeTruthy();
  } finally {
    await f.db.close();
  }
});

test("Daily Lists place mandatory work outside N and keep skipped occurrences incomplete", async () => {
  const f = await rotationFixture(["Routine"], [1]);
  try {
    const list = f.lists[0];
    await f.db.rpc(
      owner,
      {
        id: list,
        action: "daily_list",
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
        revision: 0,
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const tasks = (await f.db.rpc(owner)) as TaskDetails[];
    const mandatory = tasks.find((t) => t.title === "Routine1")!;
    await f.db.rpc(
      owner,
      {
        id: mandatory.id,
        action: "recurrence",
        recurrence: "mandatory",
        revision: mandatory.revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    let state = await f.call({ action: "ensure" });
    expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
      "Routine1",
      "Routine2",
    ]);
    await f.change({ action: "skip", task_id: mandatory.id });
    state = await f.change({ action: "refresh" });
    expect(
      state.plan!.assignments.find((a) => a.task_id === mandatory.id),
    ).toMatchObject({ disposition: "skipped", task: { completion: null } });
    await f.db.setDate("2026-12-22");
    state = await f.call({ action: "ensure" });
    expect(
      state.plan!.assignments.filter((a) => a.task_id === mandatory.id),
    ).toHaveLength(1);
    expect(
      state.plan!.assignments.find((a) => a.task_id === mandatory.id),
    ).toMatchObject({ disposition: "active", task: { completion: null } });
  } finally {
    await f.db.close();
  }
});

for (const boundary of ["finish-cycle", "wrap"])
  test(`${boundary} credits partial and early completions to their own cycles, including Undo`, async () => {
    const f = await rotationFixture(["Exercise"], [2]);
    try {
      await f.db.rpc(
        owner,
        {
          id: f.lists[0],
          action: "daily_list",
          list_type: "daily",
          allowance: 2,
          boundary,
          revision: 0,
          request_id: crypto.randomUUID(),
        },
        "organize",
      );
      let state = await f.call({ action: "ensure" });
      const [abs, chest] = state.plan!.assignments;
      await f.complete(chest.task_id);
      await f.db.setDate("2026-12-22");
      state = await f.call({ action: "ensure" });
      expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
        "Exercise1",
        "Exercise3",
      ]);
      const absCompletion = await f.complete(abs.task_id);
      // Undo removes exactly one credit while leaving Chest's cycle credit intact.
      await f.undo(abs.task_id, absCompletion);
      await f.db.setDate("2026-12-23");
      state = await f.call({ action: "ensure" });
      expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
        "Exercise1",
        "Exercise3",
      ]);
    } finally {
      await f.db.close();
    }
  });

for (const boundary of ["finish-cycle", "wrap"])
  test(`${boundary} uses the remaining cycle boundary with allowance two`, async () => {
    const f = await rotationFixture(["Exercise"], [2]);
    try {
      await f.db.rpc(
        owner,
        {
          id: f.lists[0],
          action: "daily_list",
          list_type: "daily",
          allowance: 2,
          boundary,
          revision: 0,
          request_id: crypto.randomUUID(),
        },
        "organize",
      );
      let state = await f.call({ action: "ensure" });
      for (const a of state.plan!.assignments) await f.complete(a.task_id);
      await f.db.setDate("2026-12-22");
      state = await f.call({ action: "ensure" });
      expect(state.plan!.assignments.map((a) => a.task.title)).toEqual(
        boundary === "wrap" ? ["Exercise3", "Exercise1"] : ["Exercise3"],
      );
      if (boundary === "wrap") {
        const [back, abs] = state.plan!.assignments;
        const early = await f.complete(abs.task_id);
        const last = await f.complete(back.task_id);
        await f.undo(back.task_id, last);
        await f.db.setDate("2026-12-23");
        state = await f.call({ action: "ensure" });
        expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
          "Exercise3",
          "Exercise2",
        ]);
        expect(early).toBeTruthy();
      }
    } finally {
      await f.db.close();
    }
  });
