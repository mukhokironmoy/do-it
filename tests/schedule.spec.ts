import { test, expect } from "@playwright/test";
import { owner, foreign } from "./database";
import { rotationFixture } from "./rotation-fixture";
import type { TaskDetails } from "../src/api";

test("dated work validates windows, stays outside allocation and supports early completion", async () => {
  const f = await rotationFixture(["A"], [2]);
  try {
    const tasks = (await f.db.rpc(owner)) as TaskDetails[];
    const task = tasks.find((t) => t.title === "A1")!;
    const edit = (changes: Record<string, unknown>) =>
      f.db.rpc(
        owner,
        {
          ...task,
          ...changes,
          action: "edit",
          request_id: crypto.randomUUID(),
        },
        "change_task",
      ) as Promise<TaskDetails>;
    await expect(
      edit({ scheduled_date: "2026-12-22", scheduled_start: "09:00" }),
    ).rejects.toThrow();
    await expect(
      edit({
        scheduled_date: "2026-12-22",
        scheduled_start: "10:00",
        scheduled_end: "09:00",
      }),
    ).rejects.toThrow();
    const saved = await edit({
      deadline: "2026-12-23",
      due_time: "18:00",
      scheduled_date: "2026-12-22",
      scheduled_start: "09:00",
      scheduled_end: "10:00",
    });
    expect(saved.deadline).toBe("2026-12-23");
    let state = await f.change({ action: "ensure" });
    expect(state.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A2",
      "A3",
    ]);
    state = await f.change({
      action: "add",
      task_id: task.id,
      block_id: f.blocks[0].id,
    });
    expect(state.plan!.assignments.some((a) => a.task_id === task.id)).toBe(
      true,
    );
    const completion = await f.complete(task.id);
    expect(
      ((await f.db.rpc(owner)) as TaskDetails[]).some((t) => t.id === task.id),
    ).toBe(false);
    await f.undo(task.id, completion);
    await f.db.setDate("2026-12-22");
    state = await f.call({ action: "ensure" });
    expect(state.schedule.map((e) => e.task.title)).toEqual(["A1"]);
    expect(state.schedule[0].task.deadline).toBe("2026-12-23");
    expect(state.plan!.assignments.some((a) => a.task_id === task.id)).toBe(
      false,
    );
  } finally {
    await f.db.close();
  }
});

test("schedule uses owner-local midnight and due time boundaries without future allocation", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    const task = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.title === "A1",
    )!;
    await f.db.rpc(
      owner,
      {
        ...task,
        deadline: "2026-12-22",
        due_time: "00:05",
        scheduled_date: "2026-12-21",
        scheduled_start: "09:00",
        scheduled_end: "10:00",
        action: "edit",
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    await f.db.setTime("2026-12-21T18:29:59Z");
    let state = await f.call({ action: "read" });
    expect(state.today).toBe("2026-12-21");
    expect(state.schedule[0]).toMatchObject({ missed: false, overdue: false });
    state = await f.call({ action: "ensure", date: "2026-12-22" });
    expect(state.plan).toBeNull();
    await f.db.setTime("2026-12-21T18:30:00Z");
    state = await f.call({ action: "ensure" });
    expect(state.today).toBe("2026-12-22");
    expect(state.schedule[0]).toMatchObject({ missed: true, overdue: false });
    await f.db.setTime("2026-12-21T18:35:01Z");
    expect((await f.call({ action: "read" })).schedule[0].overdue).toBe(true);
  } finally {
    await f.db.close();
  }
});

test("date edits are atomic, retryable, owner-scoped and cannot silently become recurrence", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    const task = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.title === "A1",
    )!;
    const input = {
      ...task,
      deadline: "2026-12-22",
      action: "edit",
      request_id: crypto.randomUUID(),
    };
    const saved = (await f.db.rpc(owner, input, "change_task")) as TaskDetails;
    expect(await f.db.rpc(owner, input, "change_task")).toEqual(saved);
    await expect(
      f.db.rpc(
        owner,
        { ...input, deadline: "2026-12-23", request_id: crypto.randomUUID() },
        "change_task",
      ),
    ).rejects.toThrow(/Conflict/);
    for (const user of [foreign, null]) {
      await expect(
        f.db.rpc(user, { action: "read" }, "planner"),
      ).rejects.toThrow();
      await expect(
        f.db.rpc(
          user,
          {
            ...input,
            revision: saved.revision,
            request_id: crypto.randomUUID(),
          },
          "change_task",
        ),
      ).rejects.toThrow();
    }
    const list = ((await f.db.rpc(owner)) as TaskDetails[]).find(
      (t) => t.id === f.lists[0],
    )!;
    const conversion = {
      id: list.id,
      revision: list.revision,
      action: "daily_list",
      list_type: "daily",
      allowance: 2,
      boundary: "wrap",
      request_id: crypto.randomUUID(),
    };
    await expect(f.db.rpc(owner, conversion, "organize")).rejects.toThrow(
      /Confirm loss of dates/,
    );
    expect(
      ((await f.db.rpc(owner, { id: task.id }, "task_details")) as TaskDetails)
        .deadline,
    ).toBe("2026-12-22");
    await f.db.rpc(
      owner,
      { ...conversion, confirm_date_loss: true },
      "organize",
    );
    const recurring = (await f.db.rpc(
      owner,
      { id: task.id },
      "task_details",
    )) as TaskDetails;
    expect(recurring).toMatchObject({
      recurrence: "rotational",
      deadline: null,
    });
    await expect(
      f.db.rpc(
        owner,
        {
          ...recurring,
          date: recurring.occurrence_date,
          deadline: "2026-12-22",
          action: "edit",
          request_id: crypto.randomUUID(),
        },
        "change_task",
      ),
    ).rejects.toThrow();
  } finally {
    await f.db.close();
  }
});

test("schedule orders overlaps and deadlines, retains Missed, and reconciles date edits", async () => {
  const f = await rotationFixture(["A"], [2]);
  try {
    const edit = async (id: string, changes: Record<string, unknown>) => {
      const task = (await f.db.rpc(
        owner,
        { id },
        "task_details",
      )) as TaskDetails;
      return f.db.rpc(
        owner,
        {
          ...task,
          ...changes,
          action: "edit",
          request_id: crypto.randomUUID(),
        },
        "change_task",
      ) as Promise<TaskDetails>;
    };
    let state = await f.change({ action: "ensure" });
    const [first, second] = state.plan!.assignments.map((a) => a.task_id);
    await edit(first, {
      scheduled_date: "2026-12-21",
      scheduled_start: "09:00",
      scheduled_end: "11:00",
    });
    await edit(second, {
      scheduled_date: "2026-12-21",
      scheduled_start: "10:00",
      scheduled_end: "12:00",
      deadline: "2026-12-21",
      due_time: "18:00",
    });
    const timed = await f.capture("ordinary", "Due before", f.lists[0]);
    await edit(timed, { deadline: "2026-12-21", due_time: "08:00" });
    const low = await f.capture("ordinary", "Low", f.lists[0]);
    const high = await f.capture("ordinary", "High", f.lists[0]);
    await edit(low, { deadline: "2026-12-21", priority: 1 });
    await edit(high, { deadline: "2026-12-21", priority: 5 });
    state = await f.call({ action: "read" });
    expect(state.schedule.map((e) => e.task.title)).toEqual([
      "Due before",
      "A1",
      "A2",
      "High",
      "Low",
    ]);
    expect(
      state
        .plan!.assignments.filter(
          (a) => a.block_id && a.disposition === "active",
        )
        .map((a) => a.task.title),
    ).toEqual([]);
    expect(state.schedule.find((e) => e.task.id === first)).toMatchObject({
      missed: false,
      overdue: false,
    });
    await f.db.setDate("2026-12-22");
    state = await f.call({ action: "ensure" });
    expect(state.schedule.find((e) => e.task.id === first)).toMatchObject({
      missed: true,
      overdue: false,
    });
    expect(state.schedule.find((e) => e.task.id === second)).toMatchObject({
      missed: true,
      overdue: true,
    });
    const completion = await f.complete(second);
    expect(
      (await f.call({ action: "read" })).schedule.some(
        (e) => e.task.id === second,
      ),
    ).toBe(false);
    await f.undo(second, completion);
    expect(
      (await f.call({ action: "read" })).schedule.filter(
        (e) => e.task.id === second,
      ),
    ).toHaveLength(1);
    await edit(first, { scheduled_date: "2026-12-24" });
    expect(
      (await f.call({ action: "read" })).schedule.some(
        (e) => e.task.id === first,
      ),
    ).toBe(false);
    state = await f.call({ action: "ensure", date: "2026-12-24" });
    expect(state.plan).toBeNull();
    expect(state.schedule.some((e) => e.task.id === first)).toBe(true);
    await edit(second, {
      deadline: null,
      due_time: null,
      scheduled_date: null,
      scheduled_start: null,
      scheduled_end: null,
    });
    state = await f.change({ action: "refresh" });
    expect(
      state.plan!.assignments.some((a) => a.task_id === second && a.block_id),
    ).toBe(true);
  } finally {
    await f.db.close();
  }
});

test("date changes retain assignments after Undo and restore manual early placement", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    let state = await f.change({ action: "ensure" });
    const taskId = state.plan!.assignments[0].task_id;
    const completion = await f.complete(taskId);
    await f.undo(taskId, completion);
    const edit = async (changes: Record<string, unknown>) => {
      const task = (await f.db.rpc(
        owner,
        { id: taskId },
        "task_details",
      )) as TaskDetails;
      return f.db.rpc(
        owner,
        {
          ...task,
          ...changes,
          action: "edit",
          request_id: crypto.randomUUID(),
        },
        "change_task",
      );
    };
    await edit({ deadline: "2026-12-21" });
    state = await f.change({ action: "refresh" });
    expect(
      state
        .plan!.assignments.filter((a) => a.block_id)
        .map((a) => a.task.title),
    ).toEqual(["A2"]);
    expect(state.schedule.filter((e) => e.task.id === taskId)).toHaveLength(1);
    await edit({ deadline: "2026-12-23" });
    state = await f.call({ action: "read" });
    expect(
      state.plan!.assignments.find((a) => a.task_id === taskId)?.block_id,
    ).toBeNull();
    await f.change({
      action: "move",
      task_id: taskId,
      block_id: f.blocks[0].id,
    });
    await edit({ deadline: "2026-12-21" });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.find(
        (a) => a.task_id === taskId,
      )?.block_id,
    ).toBeNull();
    await edit({ deadline: "2026-12-23" });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.find(
        (a) => a.task_id === taskId,
      )?.block_id,
    ).toBe(f.blocks[0].id);
  } finally {
    await f.db.close();
  }
});

test("only applicable times order the schedule, with due dates and stable identities breaking ties", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    const create = async (title: string, dates: Record<string, unknown>) => {
      const id = await f.capture("ordinary", title, f.lists[0]);
      const task = (await f.db.rpc(
        owner,
        { id },
        "task_details",
      )) as TaskDetails;
      await f.db.rpc(
        owner,
        { ...task, ...dates, action: "edit", request_id: crypto.randomUUID() },
        "change_task",
      );
      return id;
    };
    const first = await create("First tie", {
      deadline: "2026-12-21",
      priority: 5,
    });
    const second = await create("Second tie", {
      deadline: "2026-12-21",
      priority: 5,
    });
    await create("Older tie", { deadline: "2026-12-20", priority: 5 });
    await create("Early", { deadline: "2026-12-21", due_time: "08:00" });
    await create("Future window", {
      deadline: "2026-12-21",
      scheduled_date: "2026-12-23",
      scheduled_start: "07:00",
      scheduled_end: "09:00",
      priority: 10,
    });
    const entries = (await f.call({ action: "read" })).schedule;
    expect(entries.map((e) => e.task.title).slice(0, 3)).toEqual([
      "Early",
      "Future window",
      "Older tie",
    ]);
    expect(entries.slice(3).map((e) => e.task.id)).toEqual(
      [first, second].sort(),
    );
  } finally {
    await f.db.close();
  }
});

test("removing dates and Undo never restore an automatic assignment into spent capacity", async () => {
  const f = await rotationFixture(["A"], [1]);
  try {
    const initial = await f.change({ action: "ensure" });
    const taskId = initial.plan!.assignments[0].task_id;
    const edit = async (deadline: string | null) => {
      const task = (await f.db.rpc(
        owner,
        { id: taskId },
        "task_details",
      )) as TaskDetails;
      await f.db.rpc(
        owner,
        { ...task, deadline, action: "edit", request_id: crypto.randomUUID() },
        "change_task",
      );
    };
    await edit("2026-12-23");
    await edit(null);
    let state = await f.change({ action: "refresh" });
    expect(
      state
        .plan!.assignments.filter((a) => a.capacity_block)
        .map((a) => a.task.title),
    ).toEqual(["A1"]);
    await edit("2026-12-23");
    await f.change({ action: "refresh" });
    const completion = await f.complete(taskId);
    await f.undo(taskId, completion);
    state = await f.call({ action: "read" });
    expect(
      state
        .plan!.assignments.filter((a) => a.block_id)
        .map((a) => a.task.title),
    ).toEqual(["A2"]);
    await edit(null);
    state = await f.change({ action: "refresh" });
    expect(
      state
        .plan!.assignments.filter((a) => a.block_id)
        .map((a) => a.task.title),
    ).toEqual(["A2"]);
    // Explicit manual selection may exceed N, without charging a second slot.
    await f.change({
      action: "move",
      task_id: taskId,
      block_id: f.blocks[0].id,
    });
    await f.change({ action: "refresh" });
    expect(
      (await f.call({ action: "read" })).plan!.assignments.filter(
        (a) => a.block_id,
      ),
    ).toHaveLength(2);
    expect(
      (await f.call({ action: "read" })).plan!.assignments.filter(
        (a) => a.capacity_block,
      ),
    ).toHaveLength(1);
  } finally {
    await f.db.close();
  }
});

test("manual early completion of date-released work does not advance Horizontal Rotation", async () => {
  const f = await rotationFixture(["A", "B"], [1]);
  try {
    const state = await f.change({ action: "ensure" });
    const task = state.plan!.assignments[0].task;
    await f.db.rpc(
      owner,
      {
        ...task,
        deadline: "2026-12-23",
        action: "edit",
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    expect(
      (await f.change({ action: "refresh" }))
        .plan!.assignments.filter((a) => a.block_id)
        .map((a) => a.task.title),
    ).toEqual(["A2"]);
    await f.change({
      action: "move",
      task_id: task.id,
      block_id: f.blocks[0].id,
    });
    await f.complete(task.id);
    await f.db.setDate("2026-12-22");
    expect(
      (await f.call({ action: "ensure" })).plan!.assignments.map(
        (a) => a.task.title,
      ),
    ).toEqual(["A2"]);
  } finally {
    await f.db.close();
  }
});
