import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { owner } from "./database";
import type { TaskDetails } from "../src/api";

test("downtime expires mandatory dates once without fabricating plans or advancing rotation", async () => {
  const f = await rotationFixture();
  try {
    const daily = await f.capture("regular", "Routine", f.board);
    await f.db.rpc(
      owner,
      {
        action: "daily_list",
        id: daily,
        revision: 0,
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const mandatory = await f.capture("ordinary", "Stretch", daily);
    const detail = () =>
      f.db.rpc(
        owner,
        { id: mandatory },
        "task_details",
      ) as Promise<TaskDetails>;
    await f.db.rpc(
      owner,
      {
        action: "recurrence",
        id: mandatory,
        recurrence: "mandatory",
        revision: (await detail()).revision,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    const monday = await f.call({ action: "ensure" });
    await f.complete(
      monday.plan!.assignments.find((a) => a.task.title === "A1")!.task_id,
    );
    await f.db.setDate("2026-12-24");
    await f.change({ action: "weekday", weekday: 4, template_id: f.template });
    const thursday = await f.call({ action: "ensure" });
    expect(
      thursday
        .plan!.assignments.filter((a) => a.task.recurrence !== "mandatory")
        .map((a) => a.task.title),
    ).toEqual(["B1", "C1", "A2"]);
    expect((await f.call({ action: "ensure" })).plan).toEqual(thursday.plan);
    expect(
      (await f.call({ action: "read", date: "2026-12-21" })).plan,
    ).toMatchObject({ id: monday.plan!.id, snapshot: monday.plan!.snapshot });
    for (const date of ["2026-12-21", "2026-12-22", "2026-12-23"]) {
      const history = await f.db.rpc(
        owner,
        { id: mandatory, date },
        "task_details",
      );
      expect(history).toMatchObject({
        occurrence_date: date,
        missed: true,
        skipped: false,
      });
      expect(
        await f.db.rpc(owner, { id: mandatory, date }, "task_details"),
      ).toEqual(history);
    }
    for (const date of ["2026-12-22", "2026-12-23", "2026-12-25"])
      expect((await f.call({ action: "read", date })).plan).toBeNull();
    expect(await detail()).toMatchObject({
      missed: false,
      occurrence_date: "2026-12-24",
    });
  } finally {
    await f.db.close();
  }
});

test("two launches race trusted midnight execution, preserve skips and reject public scheduling", async () => {
  const f = await rotationFixture(["A"], [2]);
  try {
    const monday = await f.call({ action: "ensure" });
    const tasks = monday.plan!.assignments;
    await f.change({ action: "remove", task_id: tasks[1].task_id });
    await f.db.setTime("2026-12-21T18:29:59Z");
    expect((await f.call({ action: "ensure" })).today).toBe("2026-12-21");
    await f.db.setTime("2026-12-21T18:30:00Z");
    const states = await Promise.all([
      f.call({ action: "ensure" }),
      f.call({ action: "ensure" }),
      f.db.scheduled(),
    ]);
    for (const state of states) {
      expect(state).toMatchObject({
        today: "2026-12-22",
        plan: {
          id: (states[0] as import("../src/planner").PlannerState).plan!.id,
        },
      });
    }
    const current = await f.call({ action: "ensure" });
    expect(current.plan!.assignments.map((a) => a.task.title)).toEqual([
      "A2",
      "A1",
    ]);
    expect(new Set(current.plan!.assignments.map((a) => a.task_id)).size).toBe(
      2,
    );
    for (const role of ["anon", "authenticated"])
      await expect(f.db.scheduled(role)).rejects.toThrow(/permission denied/);
    expect(
      (await f.call({ action: "ensure", date: "2026-12-21" })).plan!.id,
    ).toBe(monday.plan!.id);
    expect((await f.call({ action: "read" })).plan).toEqual(current.plan);
  } finally {
    await f.db.close();
  }
});

test("rollover retains explicit skips, expires only unfinished mandatory work and carries rotational progress", async () => {
  const f = await rotationFixture(["Routine"], [2]);
  try {
    const list = f.lists[0];
    await f.db.rpc(
      owner,
      {
        action: "daily_list",
        id: list,
        revision: 0,
        list_type: "daily",
        allowance: 2,
        boundary: "wrap",
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const tasks = ((await f.db.rpc(owner)) as TaskDetails[]).filter(
      (t) => t.parent_id === list,
    );
    for (const task of tasks.slice(0, 2))
      await f.db.rpc(
        owner,
        {
          action: "recurrence",
          id: task.id,
          recurrence: "mandatory",
          revision: task.revision,
          request_id: crypto.randomUUID(),
        },
        "change_task",
      );
    let state = await f.call({ action: "ensure" });
    await f.change({ action: "skip", task_id: tasks[0].id });
    await f.complete(tasks[1].id);
    const rotation = state.plan!.assignments.find(
      (a) => a.task_id === tasks[2].id,
    )!.task;
    await f.db.setTime("2026-12-21T18:30:00Z");
    state = await f.call({ action: "ensure", date: "2026-12-21" });
    expect(
      state.plan!.assignments.find((a) => a.task_id === tasks[0].id)!.task,
    ).toMatchObject({ skipped: true, missed: false });
    expect(
      state.plan!.assignments.find((a) => a.task_id === tasks[1].id)!.task,
    ).toMatchObject({ missed: false, completion: { type: "mandatory" } });
    state = await f.call({ action: "read" });
    expect(
      state.plan!.assignments.find((a) => a.task_id === tasks[2].id)!.task
        .occurrence_id,
    ).toBe(rotation.occurrence_id);
    expect(
      state.plan!.assignments.find((a) => a.task_id === tasks[0].id)!.task,
    ).toMatchObject({
      skipped: false,
      missed: false,
      occurrence_date: "2026-12-22",
    });
  } finally {
    await f.db.close();
  }
});
