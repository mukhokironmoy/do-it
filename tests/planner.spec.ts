import { expect, test } from "@playwright/test";
import { database, owner, foreign } from "./database";
import type { PlannerState } from "../src/planner";

test("templates resolve date overrides before weekdays and retain dated snapshots", async () => {
  const db = await database();
  try {
    const read = () =>
      db.rpc(owner, { action: "read" }, "planner") as Promise<PlannerState>;
    const change = async (input: Record<string, unknown>) =>
      db.rpc(
        owner,
        {
          ...input,
          revision: (await read()).revision,
          request_id: crypto.randomUUID(),
        },
        "planner",
      ) as Promise<PlannerState>;
    const category = crypto.randomUUID(),
      template = crypto.randomUUID(),
      block = crypto.randomUUID();
    await change({ action: "category", id: category, title: "Focus" });
    await expect(
      change({
        action: "template",
        id: crypto.randomUUID(),
        title: "Invalid",
        blocks: [
          {
            id: block,
            name: "Foreign category",
            category: crypto.randomUUID(),
            n: 1,
            list_order: [],
            excluded: [],
          },
        ],
      }),
    ).rejects.toThrow("Category unavailable");
    await expect(
      change({
        action: "template",
        id: crypto.randomUUID(),
        title: "Invalid",
        blocks: [
          {
            id: block,
            name: "Foreign List",
            category,
            n: 1,
            list_order: [crypto.randomUUID()],
            excluded: [],
          },
        ],
      }),
    ).rejects.toThrow("List unavailable");
    await change({
      action: "template",
      id: template,
      title: "Working day",
      blocks: [
        {
          id: block,
          name: "Morning",
          category,
          n: 3,
          start: "09:00",
          end: "12:00",
          list_order: [],
          excluded: [],
        },
      ],
    });
    const today = (await read()).today;
    const weekday = new Date(today + "T12:00:00Z").getUTCDay();
    await change({ action: "weekday", weekday, template_id: template });
    let state = (await db.rpc(
      owner,
      { action: "ensure", date: today },
      "planner",
    )) as PlannerState;
    expect(state.plan!.template_id).toBe(template);
    expect(state.plan!.snapshot.blocks[0].name).toBe("Morning");
    await change({
      action: "template",
      id: template,
      title: "Renamed",
      blocks: [],
    });
    state = (await db.rpc(
      owner,
      { action: "ensure", date: today },
      "planner",
    )) as PlannerState;
    expect(state.plan!.snapshot.title).toBe("Working day");
    await change({ action: "override", date: today, template_id: null });
    state = (await db.rpc(
      owner,
      { action: "ensure", date: today },
      "planner",
    )) as PlannerState;
    expect(state.plan!.snapshot.blocks).toEqual([]);
    expect(state.plan!.template_id).toBeNull();
    await change({
      action: "override",
      date: "2099-01-01",
      template_id: template,
    });
    const future = (await db.rpc(
      owner,
      { action: "ensure", date: "2099-01-01" },
      "planner",
    )) as PlannerState;
    expect(future.plan).toBeNull();
    const missing = (await db.rpc(
      owner,
      { action: "ensure", date: "2000-01-01" },
      "planner",
    )) as PlannerState;
    expect(missing.plan).toBeNull();
    await expect(
      db.rpc(foreign, { action: "read" }, "planner"),
    ).rejects.toThrow();
    await expect(db.rpc(null, { action: "read" }, "planner")).rejects.toThrow();
  } finally {
    await db.close();
  }
});

test("mapping, exclusions and template replacement preserve backlog, snapshots and completion history", async () => {
  const db = await database();
  try {
    const read = () =>
      db.rpc(owner, { action: "read" }, "planner") as Promise<PlannerState>;
    const change = async (input: Record<string, unknown>) =>
      db.rpc(
        owner,
        {
          ...input,
          revision: (await read()).revision,
          request_id: crypto.randomUUID(),
        },
        "planner",
      ) as Promise<PlannerState>;
    const capture = async (kind: string, parent: string | null = null) => {
      const id = crypto.randomUUID();
      await db.rpc(owner, {
        request_id: id,
        item_kind: kind,
        parent,
        title: kind,
      });
      return id;
    };
    const board = await capture("board"),
      list = await capture("regular", board),
      otherList = await capture("regular", board);
    const task = await capture("ordinary", list),
      other = await capture("ordinary", list),
      excludedTask = await capture("ordinary", otherList);
    const category = crypto.randomUUID(),
      template = crypto.randomUUID(),
      block = crypto.randomUUID();
    const config = {
      id: block,
      name: "Focus",
      category,
      n: 0,
      start: "",
      end: "",
      list_order: [list],
      excluded: [otherList],
    };
    await change({ action: "category", id: category, title: "Focus" });
    await change({
      action: "template",
      id: template,
      title: "Day",
      blocks: [config],
    });
    // Mapping after template creation includes the new List without editing the template.
    await change({ action: "map", list_id: list, category });
    await change({ action: "map", list_id: otherList, category });
    await change({ action: "override", template_id: template });
    await db.rpc(owner, { action: "ensure" }, "planner");
    await change({ action: "add", task_id: task, block_id: block });
    await change({ action: "add", task_id: other, block_id: block });
    await expect(
      change({ action: "add", task_id: excludedTask, block_id: block }),
    ).rejects.toThrow("Incompatible");
    const completion = crypto.randomUUID();
    await db.rpc(
      owner,
      { action: "complete", id: task, revision: 0, request_id: completion },
      "change_task",
    );
    await change({
      action: "edit_day",
      blocks: [{ ...config, name: "Today only" }],
    });
    expect((await read()).templates[0].blocks[0].name).toBe("Focus");
    await change({ action: "map", list_id: list, category: null });
    await expect(
      change({
        action: "add",
        task_id: await capture("ordinary", list),
        block_id: block,
      }),
    ).rejects.toThrow("Incompatible");
    expect((await read()).plan!.assignments[0].task.completion!.id).toBe(
      completion,
    );
    await change({ action: "override", template_id: template });
    expect(
      (await read()).plan!.assignments.find((a) => a.task_id === other)!
        .disposition,
    ).toBe("postponed");
    const today = (await read()).today;
    await change({
      action: "override",
      date: "2099-01-01",
      template_id: template,
    });
    await change({ action: "weekday", weekday: 1, template_id: template });
    await change({ action: "delete_template", id: template });
    const state = await read();
    expect(state.plan!.snapshot.title).toBe("Day");
    expect(state.plan!.template_id).toBe(template);
    expect(state.days).toEqual([]);
    expect(state.today).toBe(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    );
    expect(state.plan!.local_date).toBe(today);
    const stale = {
      action: "category",
      id: crypto.randomUUID(),
      title: "Stale",
      revision: 0,
      request_id: crypto.randomUUID(),
    };
    await expect(db.rpc(owner, stale, "planner")).rejects.toThrow("Conflict");
    expect(
      ((await db.rpc(owner)) as { id: string }[]).some((i) => i.id === other),
    ).toBe(true);
  } finally {
    await db.close();
  }
});

test("manual assignments persist without duplicates, retain origins, and share completion and Undo", async () => {
  const db = await database();
  try {
    const call = (input: Record<string, unknown>) =>
      db.rpc(owner, input, "planner") as Promise<PlannerState>;
    const read = () => call({ action: "read" });
    const change = async (input: Record<string, unknown>) =>
      call({
        ...input,
        revision: (await read()).revision,
        request_id: crypto.randomUUID(),
      });
    const capture = async (
      kind: string,
      title: string,
      parent: string | null = null,
    ) => {
      const id = crypto.randomUUID();
      await db.rpc(owner, { request_id: id, item_kind: kind, parent, title });
      return id;
    };
    const board = await capture("board", "Work");
    const list = await capture("regular", "Queue", board);
    const task = await capture("ordinary", "Draft", list);
    const other = await capture("ordinary", "Review", list);
    const [a, b] = await Promise.all([
      call({ action: "ensure" }),
      call({ action: "ensure" }),
    ]);
    expect(a.plan!.id).toBe(b.plan!.id);
    const block = crypto.randomUUID(),
      second = crypto.randomUUID();
    await change({
      action: "edit_day",
      blocks: [block, second].map((id) => ({
        id,
        name: id === block ? "Morning" : "Evening",
        category: null,
        n: 0,
        start: "",
        end: "",
        list_order: [],
        excluded: [],
      })),
    });
    const add = {
      action: "add",
      task_id: task,
      block_id: block,
      revision: (await read()).revision,
      request_id: crypto.randomUUID(),
    };
    await call(add);
    await call(add); // A lost acknowledgement can be retried exactly.
    await expect(
      change({ action: "add", task_id: task, block_id: second }),
    ).rejects.toThrow();
    await change({ action: "add", task_id: other, block_id: second });
    await change({
      action: "move",
      task_id: task,
      block_id: second,
      before: other,
    });
    let state = await read();
    expect(state.plan!.assignments.map((a) => a.task_id)).toEqual([
      task,
      other,
    ]);
    expect(state.plan!.assignments[0]).toMatchObject({
      source_list: list,
      origin: "manual",
      charged_block: null,
      original_sequence: null,
      block_id: second,
    });
    const completion = crypto.randomUUID();
    await db.rpc(
      owner,
      { action: "complete", id: task, revision: 0, request_id: completion },
      "change_task",
    );
    state = await read();
    expect(state.plan!.assignments[0].task.completion!.id).toBe(completion);
    expect(state.plan!.assignments[0].task.completion).toMatchObject({
      assignment_id: state.plan!.assignments[0].id,
    });
    await db.rpc(
      owner,
      {
        action: "undo",
        id: task,
        completion_id: completion,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    expect((await read()).plan!.assignments[0].task.completion).toBeNull();
    expect(
      ((await db.rpc(owner)) as { id: string }[]).some((i) => i.id === task),
    ).toBe(true);
    await expect(
      change({ action: "map", list_id: crypto.randomUUID(), category: null }),
    ).rejects.toThrow();
    await expect(
      change({ action: "move", task_id: task, block_id: crypto.randomUUID() }),
    ).rejects.toThrow();
    const movedList = await capture("regular", "Moved queue", board);
    const category = crypto.randomUUID(),
      template = crypto.randomUUID();
    await change({ action: "category", id: category, title: "Moved work" });
    await change({ action: "map", list_id: movedList, category });
    await change({
      action: "template",
      id: template,
      title: "Replacement",
      blocks: [
        {
          id: second,
          name: "Compatible",
          category,
          n: 1,
          start: "",
          end: "",
          list_order: [],
          excluded: [],
        },
      ],
    });
    await db.rpc(
      owner,
      {
        id: other,
        revision: 0,
        request_id: crypto.randomUUID(),
        parent: movedList,
      },
      "organize",
    );
    await change({ action: "override", template_id: template });
    const moved = (await read()).plan!.assignments.find(
      (a) => a.task_id === other,
    )!;
    expect(moved).toMatchObject({
      source_list: list,
      block_id: second,
      disposition: "active",
    });
    const movedCompletion = crypto.randomUUID(),
      replacementBlock = crypto.randomUUID();
    await db.rpc(
      owner,
      {
        action: "complete",
        id: other,
        revision: 1,
        request_id: movedCompletion,
      },
      "change_task",
    );
    await change({
      action: "template",
      id: template,
      title: "Replacement",
      blocks: [
        {
          id: replacementBlock,
          name: "New Block",
          category,
          n: 1,
          start: "",
          end: "",
          list_order: [],
          excluded: [],
        },
      ],
    });
    await change({ action: "override", template_id: template });
    expect(
      (await read()).plan!.assignments.find((a) => a.task_id === other)!.task
        .completion!.id,
    ).toBe(movedCompletion);
    await db.rpc(
      owner,
      {
        action: "undo",
        id: other,
        completion_id: movedCompletion,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    expect(
      (await read()).plan!.assignments.find((a) => a.task_id === other),
    ).toMatchObject({
      block_id: replacementBlock,
      source_list: list,
      disposition: "active",
      task: { completion: null },
    });
    const current = (await read()).plan!.assignments.find(
      (a) => a.task_id === other,
    )!.task;
    const finalCompletion = crypto.randomUUID();
    await db.rpc(
      owner,
      {
        action: "complete",
        id: other,
        revision: current.revision,
        request_id: finalCompletion,
      },
      "change_task",
    );
    await change({ action: "override", template_id: null });
    await db.rpc(
      owner,
      {
        action: "undo",
        id: other,
        completion_id: finalCompletion,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    expect(
      (await read()).plan!.assignments.find((a) => a.task_id === other),
    ).toMatchObject({
      block_id: null,
      disposition: "postponed",
      task: { completion: null },
    });
  } finally {
    await db.close();
  }
});
