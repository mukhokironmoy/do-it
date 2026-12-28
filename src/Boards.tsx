import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { rpc, type Item, type TaskDetails } from "./api";
import { TaskCard } from "./Task";
import { useCompletionFeedback } from "./CompletionFeedback";
import { Organization } from "./Organization";
import { ListMapping, PlannerError, usePlanner } from "./PlannerSettings";
import { Capture } from "./Capture";
import { usePresentation } from "./preferences";
import { acceptsList, manualPlacementAction } from "./planner";

export function Boards({ items, user }: { items: Item[]; user: string }) {
  const planner = usePlanner(undefined, true);
  const { preferences, update, storageFailed } = usePresentation();
  const showCompletion = useCompletionFeedback();
  const [creating, setCreating] = useState<"board" | "list" | null>(null);
  const resize = useRef<Record<string, { x: number; width: number }>>({});
  const client = useQueryClient();
  const completion = useMutation({
    mutationFn: (input: {
      id: string;
      revision: number;
      request_id: string;
      action: string;
      occurrence_id?: string;
      date?: string;
    }) => rpc<TaskDetails>("change_task", { input }),
    onSuccess: (saved) => {
      showCompletion(saved);
      void client.invalidateQueries({ queryKey: ["planner"] });
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const movement = useMutation({
    mutationFn: (input: Record<string, unknown>) => rpc("organize", { input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["workspace"] }),
  });
  const complete = (task: Item) => {
    if (!completion.isPending && !completion.isError)
      completion.mutate({
        id: task.id,
        revision: task.revision,
        request_id: crypto.randomUUID(),
        action: "complete",
        occurrence_id: task.occurrence_id,
        date: task.occurrence_date,
      });
  };
  const recovery = useMutation({
    mutationFn: () =>
      rpc<TaskDetails>("task_details", {
        input: { id: completion.variables!.id },
      }),
    onSuccess: (task) => {
      if (task.completion) showCompletion(task);
      completion.reset();
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("new") === "1")
      document
        .querySelector<HTMLInputElement>('input[aria-label="Board name"]')
        ?.focus();
  }, [params]);
  const boards = items.filter((i) => i.kind === "board");
  const current = boards.find((i) => i.id === params.get("board")) ?? boards[0];
  const lists = items.filter((i) => i.parent_id === current?.id);
  const select = (board: string) => setParams({ board });
  return (
    <>
      <div className="boards-page">
        <h1 id="boards-heading" tabIndex={-1}>
          Boards
        </h1>
        <PlannerError planner={planner} />
        {movement.isError && (
          <p role="alert">
            Move unconfirmed. {movement.error.message}{" "}
            <button onClick={() => movement.mutate(movement.variables!)}>
              Retry move
            </button>
            <button
              onClick={() => {
                movement.reset();
                void client.invalidateQueries({ queryKey: ["workspace"] });
              }}
            >
              Reload workspace
            </button>
          </p>
        )}
        {completion.isError && (
          <p role="alert">
            Completion unconfirmed.{" "}
            <button
              disabled={recovery.isPending}
              onClick={() => completion.mutate(completion.variables!)}
            >
              Retry completion
            </button>{" "}
            <button
              disabled={recovery.isPending}
              onClick={() => recovery.mutate()}
            >
              Check saved Task
            </button>{" "}
            Reload Task details if the saved revision has changed.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4 mb-6">
          <div
            aria-label="Board selector"
            className="flex max-w-full gap-2 overflow-x-auto p-1"
          >
            {boards.map((b) => (
              <div key={b.id} className="flex shrink-0 gap-1">
                <button
                  className="shrink-0"
                  key={b.id}
                  aria-pressed={b === current}
                  onClick={() => select(b.id)}
                >
                  {b.title}
                </button>
                <Organization item={b} items={items} />
              </div>
            ))}
          </div>
          <button
            className="secondary"
            aria-expanded={
              creating === "board" || params.get("new") === "1" || !current
            }
            onClick={() => {
              setCreating("board");
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLInputElement>(
                    'input[aria-label="Board name"]',
                  )
                  ?.focus(),
              );
            }}
          >
            New Board
          </button>
          {(creating === "board" || params.get("new") === "1" || !current) && (
            <Capture
              user={user}
              kind="board"
              label="Board name"
              select={(id) => {
                setCreating(null);
                select(id);
              }}
            />
          )}
        </div>
        {!current ? (
          <p>Create a board to start collecting tasks.</p>
        ) : (
          <>
            <div className="board-heading">
              <h2>{current.title}</h2>
              <button
                aria-expanded={creating === "list"}
                onClick={() => {
                  setCreating("list");
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLInputElement>(
                        'input[aria-label="List name"]',
                      )
                      ?.focus(),
                  );
                }}
              >
                Add List
              </button>
            </div>
            {creating === "list" && (
              <section key={current.id} className="new-list">
                <Capture
                  user={user}
                  kind="regular"
                  parent={current.id}
                  label="List name"
                />
              </section>
            )}
            <div className="list-shortcuts flex gap-2 overflow-x-auto">
              {lists.map((list) => (
                <button
                  key={list.id}
                  className="secondary shrink-0"
                  onClick={() => document.getElementById(list.id)?.focus()}
                >
                  {list.title}
                </button>
              ))}
            </div>
            <div className="queue-workspace">
              {lists.map((list) => (
                <section
                  key={list.id}
                  aria-labelledby={list.id}
                  className="panel board-list"
                  style={{ width: preferences.listWidths[list.id] ?? 280 }}
                >
                  <header className="list-heading">
                    <h2 tabIndex={-1} id={list.id}>
                      {list.title}
                    </h2>
                    <span className="muted">
                      {
                        items.filter(
                          (i) => i.parent_id === list.id && !i.completion,
                        ).length
                      }
                    </span>
                    <Organization
                      item={list}
                      items={items}
                      settings={
                        planner.query.data && (
                          <>
                            <ListMapping
                              list={list}
                              state={planner.query.data}
                              change={planner.change}
                              disabled={
                                planner.query.isFetching ||
                                planner.mutation.isPending ||
                                planner.mutation.isError
                              }
                            />
                            <PlannerError planner={planner} />
                          </>
                        )
                      }
                    />
                  </header>
                  <p className="list-metadata">
                    {list.list_type === "daily" ? "Daily" : "Regular"}{" "}
                    {"\u00b7"}{" "}
                    {planner.query.data?.categories.find(
                      (category) =>
                        category.id ===
                        planner.query.data?.mappings.find(
                          (mapping) => mapping.list_id === list.id,
                        )?.category,
                    )?.title ?? "Unmapped"}
                  </p>
                  <div
                    className="list-resizer"
                    role="slider"
                    tabIndex={0}
                    aria-label={"Width of " + list.title}
                    aria-valuemin={220}
                    aria-valuemax={480}
                    aria-valuenow={preferences.listWidths[list.id] ?? 280}
                    aria-valuetext={
                      (preferences.listWidths[list.id] ?? 280) + " pixels"
                    }
                    onKeyDown={(event) => {
                      const width = preferences.listWidths[list.id] ?? 280;
                      const next =
                        event.key === "Home"
                          ? 220
                          : event.key === "End"
                            ? 480
                            : event.key === "ArrowLeft"
                              ? width - 10
                              : event.key === "ArrowRight"
                                ? width + 10
                                : null;
                      if (next !== null) {
                        event.preventDefault();
                        update({
                          listWidths: {
                            ...preferences.listWidths,
                            [list.id]: Math.max(220, Math.min(480, next)),
                          },
                        });
                      }
                    }}
                    onPointerDown={(event) => {
                      resize.current[list.id] = {
                        x: event.clientX,
                        width: preferences.listWidths[list.id] ?? 280,
                      };
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                      const start = resize.current[list.id];
                      if (
                        start &&
                        event.currentTarget.hasPointerCapture(event.pointerId)
                      )
                        update({
                          listWidths: {
                            ...preferences.listWidths,
                            [list.id]: Math.max(
                              220,
                              Math.min(
                                480,
                                start.width + event.clientX - start.x,
                              ),
                            ),
                          },
                        });
                    }}
                    onPointerUp={(event) => {
                      delete resize.current[list.id];
                      event.currentTarget.releasePointerCapture(
                        event.pointerId,
                      );
                    }}
                    onPointerCancel={() => {
                      delete resize.current[list.id];
                    }}
                  />
                  <Capture
                    user={user}
                    kind="ordinary"
                    parent={list.id}
                    label={"Task in " + list.title}
                    top
                  />
                  <div className="list-scroll">
                    <div
                      data-drop-list={list.id}
                      className="min-h-11 rounded border border-dashed border-stone-300 p-2"
                    >
                      Drop here to append
                    </div>
                    <ul className="my-4 grid gap-2">
                      {items
                        .filter((i) => i.parent_id === list.id && !i.completion)
                        .map((task) => (
                          <li
                            key={task.id}
                            data-drop-list={list.id}
                            data-drop-before={task.id}
                            className="board-task"
                          >
                            <button
                              className="secondary touch-none"
                              aria-label={"Drag " + task.title}
                              disabled={movement.isPending || movement.isError}
                              onPointerDown={(e) => {
                                e.currentTarget.setPointerCapture(e.pointerId);
                              }}
                              onPointerMove={(e) => {
                                if (
                                  !e.currentTarget.hasPointerCapture(
                                    e.pointerId,
                                  )
                                )
                                  return;
                                const bounds = e.currentTarget
                                  .closest(".queue-workspace")
                                  ?.getBoundingClientRect();
                                if (bounds)
                                  e.currentTarget
                                    .closest(".queue-workspace")
                                    ?.scrollBy({
                                      left:
                                        e.clientX > bounds.right - 50
                                          ? 20
                                          : e.clientX < bounds.left + 50
                                            ? -20
                                            : 0,
                                    });
                                if (e.clientY > window.innerHeight - 60)
                                  window.scrollBy(0, 20);
                                if (e.clientY < 60) window.scrollBy(0, -20);
                              }}
                              onPointerUp={(e) => {
                                const target = document
                                  .elementFromPoint(e.clientX, e.clientY)
                                  ?.closest<HTMLElement>("[data-drop-list]");
                                if (
                                  !target ||
                                  target.dataset.dropBefore === task.id
                                )
                                  return;
                                const losesRecurrence =
                                  !!task.recurrence &&
                                  items.find(
                                    (i) => i.id === target.dataset.dropList,
                                  )?.list_type !== "daily";
                                if (
                                  losesRecurrence &&
                                  !window.confirm(
                                    "Moving to a Regular List removes recurrence. Continue?",
                                  )
                                )
                                  return;
                                const losesDates =
                                  !!(task.deadline || task.scheduled_date) &&
                                  items.find(
                                    (item) =>
                                      item.id === target.dataset.dropList,
                                  )?.list_type === "daily";
                                if (
                                  losesDates &&
                                  !window.confirm(
                                    "Moving to Daily removes Deadline " +
                                      (task.deadline ?? "none") +
                                      " and Scheduled Commitment " +
                                      (task.scheduled_date ?? "none") +
                                      " " +
                                      (task.scheduled_start ?? "") +
                                      "–" +
                                      (task.scheduled_end ?? "") +
                                      ". Convert to rotational and continue?",
                                  )
                                )
                                  return;
                                movement.mutate({
                                  id: task.id,
                                  revision: task.revision,
                                  request_id: crypto.randomUUID(),
                                  parent: target.dataset.dropList,
                                  before: target.dataset.dropBefore ?? null,
                                  confirm_recurrence_loss: losesRecurrence,
                                  confirm_date_loss: losesDates,
                                });
                              }}
                            >
                              Drag
                            </button>
                            <TaskCard
                              task={task}
                              complete={complete}
                              pending={
                                completion.isPending || completion.isError
                              }
                              actions={
                                <Organization
                                  item={task}
                                  items={items}
                                  menu
                                  disabled={
                                    completion.isPending || completion.isError
                                  }
                                  settings={
                                    planner.query.data?.plan && (
                                      <label>
                                        Add {task.title} to today
                                        <select
                                          aria-label={
                                            "Add " + task.title + " to today"
                                          }
                                          value=""
                                          disabled={
                                            planner.query.isFetching ||
                                            planner.mutation.isError ||
                                            planner.mutation.isPending ||
                                            !manualPlacementAction(
                                              planner.query.data,
                                              task.id,
                                            )
                                          }
                                          onChange={(e) => {
                                            const action =
                                              manualPlacementAction(
                                                planner.query.data!,
                                                task.id,
                                              );
                                            if (e.target.value && action)
                                              planner.change({
                                                action,
                                                task_id: task.id,
                                                block_id: e.target.value,
                                              });
                                          }}
                                        >
                                          <option value="">Select Block</option>
                                          {planner.query.data.plan.snapshot.blocks
                                            .filter((b) =>
                                              acceptsList(
                                                planner.query.data!,
                                                b,
                                                task.parent_id,
                                                planner.query.data!.plan!
                                                  .snapshot.blank,
                                              ),
                                            )
                                            .map((b) => (
                                              <option key={b.id} value={b.id}>
                                                {b.name}
                                              </option>
                                            ))}
                                        </select>
                                      </label>
                                    )
                                  }
                                />
                              }
                            />
                          </li>
                        ))}
                    </ul>
                    {items.some(
                      (task) => task.parent_id === list.id && task.completion,
                    ) && (
                      <details className="completed-daily">
                        <summary>
                          Completed daily (
                          {
                            items.filter(
                              (task) =>
                                task.parent_id === list.id && task.completion,
                            ).length
                          }
                          )
                        </summary>
                        {items
                          .filter(
                            (task) =>
                              task.parent_id === list.id && task.completion,
                          )
                          .map((task) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              complete={complete}
                              pending={completion.isPending}
                            />
                          ))}
                      </details>
                    )}
                  </div>
                  <Capture
                    user={user}
                    kind="ordinary"
                    parent={list.id}
                    label={"Task in " + list.title}
                  />
                </section>
              ))}
            </div>
          </>
        )}
        {storageFailed && (
          <p role="alert">List widths could not be saved on this device.</p>
        )}
      </div>
    </>
  );
}
