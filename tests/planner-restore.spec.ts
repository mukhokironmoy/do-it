import { test, expect } from "@playwright/test";
import { rotationFixture } from "./rotation-fixture";
import { owner } from "./database";

for (const recurring of [false, true])
  test(`D09 ${recurring ? "rotational" : "ordinary"} restore retains identity, charge and sequence across replay and refresh`, async () => {
    const f = await rotationFixture(["A"], [1, 0, 0]);
    try {
      if (recurring)
        await f.db.rpc(
          owner,
          {
            action: "daily_list",
            id: f.lists[0],
            revision: 0,
            list_type: "daily",
            allowance: 1,
            boundary: "wrap",
            request_id: crypto.randomUUID(),
          },
          "organize",
        );
      await f.change({
        action: "template",
        id: f.template,
        title: "Day",
        blocks: f.blocks.map((block, index) =>
          index === 2 ? { ...block, excluded: [f.lists[0]] } : block,
        ),
      });
      const initial = await f.call({ action: "ensure" });
      const assignment = initial.plan!.assignments[0];
      expect(assignment.origin).toBe("automatic");
      expect(assignment.task.recurrence).toBe(recurring ? "rotational" : null);
      await f.change({ action: "remove", task_id: assignment.task_id });
      await expect(
        f.change({
          action: "move",
          task_id: assignment.task_id,
          block_id: f.blocks[2].id,
        }),
      ).rejects.toThrow("Incompatible Block");
      expect(
        (await f.call({ action: "read" })).plan!.assignments[0],
      ).toMatchObject({
        id: assignment.id,
        disposition: "postponed",
        block_id: null,
      });
      const restore = {
        action: "move",
        task_id: assignment.task_id,
        block_id: f.blocks[1].id,
        revision: (await f.call({ action: "read" })).revision,
        request_id: crypto.randomUUID(),
      };
      await f.call(restore);
      await f.call(restore);
      await expect(
        f.call({ ...restore, block_id: f.blocks[0].id }),
      ).rejects.toThrow();
      for (let i = 0; i < 2; i++) {
        const state = await f.change({ action: "refresh" });
        expect(state.plan!.assignments).toHaveLength(1);
        expect(state.plan!.assignments[0]).toMatchObject({
          id: assignment.id,
          task_id: assignment.task_id,
          source_list: assignment.source_list,
          original_sequence: assignment.original_sequence,
          charged_block: assignment.charged_block,
          capacity_block: assignment.capacity_block,
          disposition: "active",
          block_id: f.blocks[1].id,
        });
        expect(state.plan!.assignments[0].task.occurrence_id).toBe(
          assignment.task.occurrence_id,
        );
      }
      await expect(
        f.change({
          action: "move",
          task_id: assignment.task_id,
          block_id: crypto.randomUUID(),
        }),
      ).rejects.toThrow();
      await expect(
        f.change({
          action: "move",
          task_id: assignment.task_id,
          block_id: f.blocks[0].id,
          date: "2026-12-22",
        }),
      ).rejects.toThrow();
      await f.complete(assignment.task_id);
      await expect(
        f.change({
          action: "move",
          task_id: assignment.task_id,
          block_id: f.blocks[0].id,
        }),
      ).rejects.toThrow();
    } finally {
      await f.db.close();
    }
  });

test("D09 move must reject a skipped mandatory occurrence", async () => {
  const f = await rotationFixture(["Daily"], [1]);
  try {
    await f.db.rpc(
      owner,
      {
        action: "daily_list",
        id: f.lists[0],
        revision: 0,
        list_type: "daily",
        allowance: 1,
        boundary: "wrap",
        request_id: crypto.randomUUID(),
      },
      "organize",
    );
    const task = (
      (await f.db.rpc(owner)) as {
        id: string;
        revision: number;
        title: string;
      }[]
    ).find((t) => t.title === "Daily1")!;
    await f.db.rpc(
      owner,
      {
        action: "recurrence",
        id: task.id,
        revision: task.revision,
        recurrence: "mandatory",
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
    const initial = await f.call({ action: "ensure" });
    const earlierMove = {
      action: "move",
      task_id: task.id,
      block_id: f.blocks[0].id,
      revision: initial.revision,
      request_id: crypto.randomUUID(),
    };
    const moved = await f.call(earlierMove);
    const skipped = await f.change({ action: "skip", task_id: task.id });
    expect(
      skipped.plan!.assignments.find((a) => a.task_id === task.id),
    ).toMatchObject({
      disposition: "skipped",
      task: { skipped: true, completion: null },
    });
    // Receipt replay must not apply an earlier valid move after a later skip.
    expect(await f.call(earlierMove)).toEqual(moved);
    expect(await f.call({ action: "read" })).toEqual(skipped);
    const move = {
      action: "move",
      task_id: task.id,
      block_id: f.blocks[0].id,
      revision: skipped.revision,
      request_id: crypto.randomUUID(),
    };
    for (let retry = 0; retry < 2; retry++) {
      await expect(f.call(move)).rejects.toThrow(
        "Skipped mandatory occurrence",
      );
      expect(await f.call({ action: "read" })).toEqual(skipped);
    }
  } finally {
    await f.db.close();
  }
});
