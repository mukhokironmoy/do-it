import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item, type TaskDetails } from "./api";
import { TaskCard, UndoCompletion } from "./Task";
import { Schedule } from "./Schedule";
import {
  BlockEditor,
  PlannerError,
  TemplateOptions,
  TemplateSettings,
  usePlanner,
} from "./PlannerSettings";
import {
  acceptsList,
  assignedTemplate,
  manualPlacementAction,
  type Block,
  type PlannerState,
} from "./planner";

function DayEditor({
  blocks,
  save,
  state,
  items,
  blank,
  cancel,
}: {
  blocks: Block[];
  save: (blocks: Block[]) => void;
  state: PlannerState;
  items: Item[];
  blank: boolean;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState(blocks);
  return (
    <form
      className="panel grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(draft);
      }}
    >
      <h2>Edit this day only</h2>
      <BlockEditor
        blocks={draft}
        setBlocks={setDraft}
        state={state}
        items={items}
        blank={blank}
      />
      <button>Save day</button>
      <button type="button" className="secondary" onClick={cancel}>
        Cancel day edit
      </button>
    </form>
  );
}

export function DailyTasks({ items }: { items: Item[] }) {
  const [date, setDate] = useState<string>();
  const planner = usePlanner(date, true);
  const { query, change } = planner;
  const [editing, setEditing] = useState(false);
  const [completed, setCompleted] = useState<TaskDetails | null>(null);
  const client = useQueryClient();
  const completion = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      rpc<TaskDetails>("change_task", { input }),
    onSuccess: (task) => {
      setCompleted(task);
      void client.invalidateQueries({ queryKey: ["planner"] });
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const state = query.data;
  const plan = state?.plan;
  const day = date ?? state?.today;
  const today = day === state?.today;
  return (
    <>
      <h1>Daily Tasks</h1>
      <PlannerError planner={planner} />
      {query.isPending && <p role="status">Loading Daily Plan…</p>}
      {state && (
        <>
          <div className="panel grid gap-3 sm:grid-cols-2">
            <label>
              Date
              <input
                type="date"
                value={day ?? ""}
                onChange={(e) => {
                  if (e.target.value) {
                    setDate(e.target.value);
                    setEditing(false);
                  }
                }}
              />
            </label>
            <label>
              Template for this date
              <select
                aria-label="Template for this date"
                value={
                  (plan ? plan.template_id : assignedTemplate(state, day!)) ??
                  ""
                }
                disabled={planner.mutation.isPending || day! < state.today}
                onChange={(e) =>
                  change({
                    action: "override",
                    template_id: e.target.value || null,
                  })
                }
              >
                <TemplateOptions state={state} />
                {plan?.template_id &&
                  !state.templates.some((t) => t.id === plan.template_id) && (
                    <option value={plan.template_id}>
                      {plan.snapshot.title} (saved snapshot)
                    </option>
                  )}
              </select>
            </label>
            <button
              className="secondary"
              disabled={day! < state.today}
              onClick={() => change({ action: "override", clear: true })}
            >
              Use weekday default
            </button>
            <button
              className="secondary"
              onClick={() => {
                void query.refetch();
                void client.invalidateQueries({ queryKey: ["workspace"] });
              }}
            >
              Synchronize
            </button>
          </div>
          {today && (
            <button
              disabled={planner.mutation.isPending}
              onClick={() => change({ action: "refresh" })}
            >
              Refresh
            </button>
          )}
          <TemplateSettings planner={planner} items={items} />
          <div className="daily-layout">
            <Schedule
              entries={state.schedule}
              date={day!}
              today={today}
              pending={
                completion.isPending || completion.isError || day! < state.today
              }
              complete={(task) =>
                completion.mutate({
                  action: "complete",
                  id: task.id,
                  revision: task.revision,
                  request_id: crypto.randomUUID(),
                })
              }
            />
            <div className="min-w-0">
              {completed && (
                <UndoCompletion
                  key={completed.completion!.id}
                  task={completed}
                  done={() => setCompleted(null)}
                />
              )}
              {completion.isError && (
                <p role="alert">
                  Completion unconfirmed. {completion.error.message}{" "}
                  <button
                    onClick={() => completion.mutate(completion.variables!)}
                  >
                    Retry completion
                  </button>{" "}
                  <button
                    onClick={async () => {
                      await query.refetch();
                      completion.reset();
                    }}
                  >
                    Reload saved plan
                  </button>
                </p>
              )}
              {plan ? (
                <>
                  <h2>{plan.snapshot.title}</h2>
                  {today && (
                    <button
                      className="my-4"
                      onClick={() => setEditing(!editing)}
                    >
                      Edit this day only
                    </button>
                  )}
                  {editing && (
                    <DayEditor
                      key={plan.id}
                      blocks={plan.snapshot.blocks}
                      state={state}
                      items={items}
                      blank={plan.snapshot.blank}
                      save={(blocks) =>
                        change({ action: "edit_day", blocks }, () =>
                          setEditing(false),
                        )
                      }
                      cancel={() => setEditing(false)}
                    />
                  )}
                  {plan.snapshot.blocks.length === 0 && (
                    <p className="panel">
                      Nothing planned for today. Add a custom Block with “Edit
                      this day only”, or select a template.
                    </p>
                  )}
                  <div className="grid gap-4 my-4">
                    {plan.snapshot.blocks.map((block) => {
                      const assignments = plan.assignments.filter(
                        (a) =>
                          a.block_id === block.id &&
                          (today
                            ? a.disposition === "active" && !a.task.completion
                            : a.disposition !== "postponed"),
                      );
                      const available = items.filter(
                        (i) =>
                          i.kind === "ordinary" &&
                          manualPlacementAction(state, i.id) !== null &&
                          acceptsList(
                            state,
                            block,
                            i.parent_id,
                            plan.snapshot.blank,
                          ),
                      );
                      return (
                        <section
                          key={block.id}
                          className="panel"
                          aria-label={block.name}
                        >
                          <h2>{block.name}</h2>
                          <p>
                            N: {block.n} {block.start}{" "}
                            {block.end && "– " + block.end}
                          </p>
                          {!assignments.length && (
                            <p>No pending Tasks in this Block.</p>
                          )}
                          <ul className="grid gap-3 my-4">
                            {assignments.map((a, index) => (
                              <li
                                key={a.id}
                                className="rounded bg-stone-100 p-3"
                              >
                                <TaskCard
                                  task={a.task}
                                  pending={
                                    !today ||
                                    completion.isPending ||
                                    completion.isError
                                  }
                                  complete={(task) =>
                                    completion.mutate({
                                      action: "complete",
                                      id: task.id,
                                      revision: task.revision,
                                      occurrence_id: task.occurrence_id,
                                      date: task.occurrence_date,
                                      request_id: crypto.randomUUID(),
                                    })
                                  }
                                />
                                {!today && (
                                  <p className="text-sm">
                                    {a.task.skipped
                                      ? "Skipped"
                                      : a.task.missed
                                        ? "Missed"
                                        : a.task.completion
                                          ? "Completed"
                                          : "Unfinished"}
                                  </p>
                                )}
                                <p className="text-sm">
                                  From{" "}
                                  {items.find((i) => i.id === a.source_list)
                                    ?.title ?? "original List"}{" "}
                                  · {a.origin}
                                </p>
                                {today && (
                                  <div className="flex flex-wrap gap-2 mt-2">
                                    <button
                                      className="secondary"
                                      disabled={
                                        index === 0 ||
                                        planner.mutation.isPending
                                      }
                                      onClick={() =>
                                        change({
                                          action: "move",
                                          task_id: a.task_id,
                                          block_id: block.id,
                                          before:
                                            assignments[index - 1].task_id,
                                        })
                                      }
                                    >
                                      Earlier {a.task.title}
                                    </button>
                                    <button
                                      className="secondary"
                                      disabled={planner.mutation.isPending}
                                      onClick={() =>
                                        change({
                                          action:
                                            a.task.recurrence === "mandatory"
                                              ? "skip"
                                              : "remove",
                                          task_id: a.task_id,
                                        })
                                      }
                                    >
                                      {a.task.recurrence === "mandatory"
                                        ? `Skip ${a.task.title} today`
                                        : `Postpone ${a.task.title} until Tomorrow`}
                                    </button>
                                    <label>
                                      Move {a.task.title}
                                      <select
                                        value={block.id}
                                        onChange={(e) =>
                                          change({
                                            action: "move",
                                            task_id: a.task_id,
                                            block_id: e.target.value,
                                          })
                                        }
                                      >
                                        {plan.snapshot.blocks
                                          .filter((b) =>
                                            acceptsList(
                                              state,
                                              b,
                                              a.task.parent_id,
                                              plan.snapshot.blank,
                                            ),
                                          )
                                          .map((b) => (
                                            <option key={b.id} value={b.id}>
                                              {b.name}
                                            </option>
                                          ))}
                                      </select>
                                    </label>
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                          {today && (
                            <label>
                              Add existing Task to {block.name}
                              <select
                                value=""
                                disabled={planner.mutation.isPending}
                                onChange={(e) => {
                                  const action = manualPlacementAction(
                                    state,
                                    e.target.value,
                                  );
                                  if (e.target.value && action)
                                    change({
                                      action,
                                      task_id: e.target.value,
                                      block_id: block.id,
                                    });
                                }}
                              >
                                <option value="">Select Task</option>
                                {available.map((task) => (
                                  <option key={task.id} value={task.id}>
                                    {task.title} —{" "}
                                    {
                                      items.find((i) => i.id === task.parent_id)
                                        ?.title
                                    }
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </section>
                      );
                    })}
                  </div>
                  {plan.assignments.some(
                    (a) => a.disposition === "postponed" && !a.task.completion,
                  ) && (
                    <section className="panel">
                      <h2>Postponed until Tomorrow</h2>
                      {plan.assignments
                        .filter(
                          (a) =>
                            a.disposition === "postponed" && !a.task.completion,
                        )
                        .map((a) => (
                          <p key={a.id}>
                            {a.task.title} —{" "}
                            {items.find((i) => i.id === a.source_list)?.title}
                          </p>
                        ))}
                    </section>
                  )}
                </>
              ) : (
                <p className="panel">
                  No saved Daily Plan. Future dates show template assignments;
                  work is planned when the day arrives.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
