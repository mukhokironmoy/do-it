import type { TaskDetails } from "./api";
export type Block = {
  id: string;
  name: string;
  category: string | null;
  n: number;
  start: string;
  end: string;
  list_order: string[];
  excluded: string[];
};
export type Template = { id: string; title: string; blocks: Block[] };
export type Assignment = {
  id: string;
  task_id: string;
  source_list: string;
  origin: "manual" | "automatic";
  original_sequence: number | null;
  charged_block: string | null;
  capacity_block: string | null;
  capacity_released: boolean;
  block_id: string | null;
  disposition: "active" | "postponed" | "skipped";
  task: TaskDetails;
};
export type PlannerState = {
  schedule: { task: TaskDetails; missed: boolean; overdue: boolean }[];
  revision: number;
  today: string;
  categories: { id: string; title: string }[];
  mappings: { list_id: string; category: string }[];
  templates: Template[];
  days: { day: string; template_id: string | null }[];
  plan: null | {
    id: string;
    local_date: string;
    template_id: string | null;
    snapshot: { title: string; blocks: Block[]; blank: boolean };
    assignments: Assignment[];
  };
};
export function manualPlacementAction(state: PlannerState, taskId: string) {
  if (!state.plan || state.schedule.some((entry) => entry.task.id === taskId))
    return null;
  const assignment = state.plan.assignments.find((a) => a.task_id === taskId);
  if (!assignment) return "add";
  return assignment.block_id === null &&
    assignment.disposition === "active" &&
    !assignment.task.completion
    ? "move"
    : null;
}
export function newBlock(): Block {
  return {
    id: crypto.randomUUID(),
    name: "New Block",
    category: null,
    n: 3,
    start: "",
    end: "",
    list_order: [],
    excluded: [],
  };
}
export function acceptsList(
  state: PlannerState,
  block: Block,
  listId: string | null,
  blank: boolean,
) {
  return (
    blank ||
    (listId !== null &&
      !block.excluded.includes(listId) &&
      state.mappings.some(
        (m) => m.list_id === listId && m.category === block.category,
      ))
  );
}
export function assignedTemplate(state: PlannerState, date: string) {
  const override = state.days.find((d) => d.day === date);
  if (override) return override.template_id;
  const weekday = new Date(date + "T12:00:00Z").getUTCDay();
  return (
    state.days.find((d) => d.day === "weekday:" + weekday)?.template_id ?? null
  );
}

// Block progress only: Schedule does not expose historical completed dated work.
// Effective completion comes from the saved assignment, never an inferred date.
export function progressAssignments(state: PlannerState, blockId?: string) {
  const seen = new Set<string>();
  const blocks = new Set(state.plan?.snapshot.blocks.map((b) => b.id));
  const schedule = new Set(state.schedule.map((e) => e.task.id));
  return (state.plan?.assignments ?? []).filter((a) => {
    const key = a.task_id + ":" + (a.task.occurrence_id ?? "ordinary");
    if (
      !a.block_id ||
      !blocks.has(a.block_id) ||
      (blockId && a.block_id !== blockId) ||
      a.disposition !== "active" ||
      a.task.skipped ||
      a.task.missed ||
      schedule.has(a.task_id) ||
      seen.has(key)
    )
      return false;
    seen.add(key);
    return true;
  });
}

export function restoreDestinations(
  state: PlannerState,
  assignment: Assignment,
) {
  if (
    !state.plan ||
    state.plan.local_date !== state.today ||
    assignment.disposition !== "postponed" ||
    assignment.task.completion ||
    assignment.task.skipped ||
    assignment.task.missed ||
    assignment.task.recurrence === "mandatory" ||
    state.schedule.some((e) => e.task.id === assignment.task_id)
  )
    return [];
  return state.plan.snapshot.blocks.filter((b) =>
    acceptsList(
      state,
      b,
      assignment.task.parent_id,
      state.plan!.snapshot.blank,
    ),
  );
}
