import { database, owner } from "./database";
import type { PlannerState } from "../src/planner";

export async function rotationFixture(
  prefixes = ["A", "B", "C"],
  targets = [3],
) {
  const db = await database();
  await db.setDate("2026-12-21");
  const call = (input: Record<string, unknown>) =>
    db.rpc(owner, input, "planner") as Promise<PlannerState>;
  const change = async (input: Record<string, unknown>) =>
    call({
      ...input,
      revision: (await call({ action: "read" })).revision,
      request_id: crypto.randomUUID(),
    });
  const capture = async (
    kind: string,
    title: string,
    parent: string | null = null,
  ) => {
    const id = crypto.randomUUID();
    await db.rpc(owner, { request_id: id, item_kind: kind, title, parent });
    return id;
  };
  const board = await capture("board", "Work");
  const lists: string[] = [];
  const category = crypto.randomUUID();
  await change({ action: "category", id: category, title: "Work" });
  for (const prefix of prefixes) {
    const list = await capture("regular", prefix, board);
    lists.push(list);
    await change({ action: "map", list_id: list, category });
    for (const number of [1, 2, 3])
      await capture("ordinary", prefix + number, list);
  }
  const template = crypto.randomUUID();
  const blocks = targets.map((n, index) => ({
    id: crypto.randomUUID(),
    name: "Block " + index,
    category,
    n,
    list_order: lists,
    excluded: [],
    start: "",
    end: "",
  }));
  await change({ action: "template", id: template, title: "Day", blocks });
  for (const weekday of [1, 2, 3])
    await change({ action: "weekday", weekday, template_id: template });
  const complete = async (taskId: string) => {
    const task = (await db.rpc(owner, { id: taskId }, "task_details")) as {
      revision: number;
      occurrence_id?: string;
      occurrence_date?: string;
    };
    const id = crypto.randomUUID();
    await db.rpc(
      owner,
      {
        action: "complete",
        id: taskId,
        revision: task.revision,
        occurrence_id: task.occurrence_id,
        date: task.occurrence_date,
        request_id: id,
      },
      "change_task",
    );
    return id;
  };
  const undo = (taskId: string, completionId: string) =>
    db.rpc(
      owner,
      {
        action: "undo",
        id: taskId,
        completion_id: completionId,
        request_id: crypto.randomUUID(),
      },
      "change_task",
    );
  return {
    db,
    call,
    change,
    capture,
    board,
    lists,
    category,
    template,
    blocks,
    complete,
    undo,
  };
}
