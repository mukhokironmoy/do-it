export type RotationSnapshot = {
  revision: number;
  generated: boolean;
  plan: {
    id: string;
    snapshot: {
      blank: boolean;
      blocks: {
        id: string;
        category: string;
        n: number;
        list_order: string[];
        excluded: string[];
      }[];
    };
  };
  assignments?: {
    source_list: string;
    category: string;
    original_sequence: number;
    capacity_block: string | null;
  }[];
  lists: { id: string; category: string }[];
  tasks: { id: string; parent_id: string }[];
  history: {
    category: string;
    source_list: string;
    completed: boolean;
    local_date: string;
    original_sequence: number;
  }[];
};
export type Selection = {
  task_id: string;
  source_list: string;
  category: string;
  charged_block: string;
  original_sequence: number;
};

export function selectRegular(snapshot: RotationSnapshot): Selection[] {
  if (snapshot.generated || snapshot.plan.snapshot.blank) return [];
  const selected: Selection[] = [];
  const cursors = new Map<string, { list: string; after: boolean }>();
  // Only days with effective automatic completions commit category progress.
  for (const category of new Set(snapshot.history.map((a) => a.category))) {
    const history = snapshot.history.filter((a) => a.category === category);
    const date = history.find((a) => a.completed)?.local_date;
    if (!date) continue;
    const day = history.filter((a) => a.local_date === date);
    const unfinished = day.find((a) => !a.completed);
    cursors.set(category, {
      list: (unfinished ?? day[day.length - 1]).source_list,
      after: !unfinished,
    });
  }
  const existing = snapshot.assignments ?? [];
  for (const a of existing)
    cursors.set(a.category, { list: a.source_list, after: true });
  const sequence =
    Math.max(-1, ...existing.map((a) => a.original_sequence)) + 1;
  for (const block of snapshot.plan.snapshot.blocks) {
    const mapped = snapshot.lists
      .filter((l) => l.category === block.category)
      .map((l) => l.id);
    // Retain unavailable Lists in the ring to locate their next configured turn.
    const ring = [...new Set([...block.list_order, ...mapped])];
    const cursor = cursors.get(block.category);
    const at = cursor ? ring.indexOf(cursor.list) : -1;
    let position = at < 0 ? 0 : at + (cursor!.after ? 1 : 0);
    let empty = 0;
    for (
      let count = 0;
      count <
        Math.max(
          0,
          block.n -
            existing.filter((a) => a.capacity_block === block.id).length,
        ) &&
      ring.length &&
      empty < ring.length;
    ) {
      const list = ring[position++ % ring.length];
      const task =
        mapped.includes(list) && !block.excluded.includes(list)
          ? snapshot.tasks.find(
              (t) =>
                t.parent_id === list &&
                !selected.some((a) => a.task_id === t.id),
            )
          : undefined;
      if (!task) {
        empty++;
        continue;
      }
      selected.push({
        task_id: task.id,
        source_list: list,
        category: block.category,
        charged_block: block.id,
        original_sequence: sequence + selected.length,
      });
      cursors.set(block.category, { list, after: true });
      count++;
      empty = 0;
    }
  }
  return selected;
}

export async function ensureAutomatic(
  input: Record<string, unknown>,
  snapshot: () => Promise<RotationSnapshot | null>,
  commit: (revision: number, selections: Selection[]) => Promise<boolean>,
  read: () => Promise<unknown>,
) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const state = await snapshot();
    if (!state || state.generated) return read();
    if (await commit(state.revision, selectRegular(state))) return read();
  }
  throw new Error(`Conflict: reload planner for ${input.date ?? "today"}`);
}
