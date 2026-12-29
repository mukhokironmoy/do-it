import { useState } from "react";
import { Link } from "react-router";
import type { Item } from "./api";
import { TaskCard, type CompleteTask } from "./Task";
import { Capture } from "./Capture";
import { DragHandle } from "./DragHandle";
import { PlannerDialog } from "./PlannerDialog";
import { PlannerError, type Planner } from "./PlannerSettings";
import {
  acceptsList,
  manualPlacementAction,
  progressAssignments,
  type Assignment,
  type Block,
} from "./planner";
import { usePresentation } from "./preferences";

export function Source({
  assignment,
  items,
}: {
  assignment: Assignment;
  items: Item[];
}) {
  const list = items.find((i) => i.id === assignment.source_list);
  return (
    <p className="task-source">
      From{" "}
      {list ? (
        <Link to={`/boards?board=${list.parent_id}&list=${list.id}`}>
          {list.title}
        </Link>
      ) : (
        "Original List unavailable"
      )}
    </p>
  );
}

export function AddToBlock({
  block,
  planner,
  items,
  close,
}: {
  block: Block;
  planner: Planner;
  items: Item[];
  close: () => void;
}) {
  const { owner } = usePresentation();
  const state = planner.query.data!;
  const [source, setSource] = useState("");
  const [selected, setSelected] = useState("");
  const [creating, setCreating] = useState(false);
  const busy = planner.mutation.isPending || planner.mutation.isError;
  const lists = items.filter(
    (i) =>
      i.kind === "regular" &&
      acceptsList(state, block, i.id, state.plan!.snapshot.blank),
  );
  const available = items.filter(
    (i) =>
      i.kind === "ordinary" &&
      i.parent_id === source &&
      !i.completion &&
      !i.skipped &&
      manualPlacementAction(state, i.id),
  );
  return (
    <PlannerDialog
      title={`Add Task to ${block.name}`}
      close={close}
      busy={busy}
    >
      <PlannerError planner={planner} />
      <p>
        Choose a source List, then eligible work. Manual additions may exceed
        the automatic target.
      </p>
      <label>
        Source List
        <select
          aria-label="Source List"
          value={source}
          disabled={busy}
          onChange={(e) => {
            setSource(e.target.value);
            setSelected("");
            setCreating(false);
          }}
        >
          <option value="">Choose a List</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {items.find((i) => i.id === list.parent_id)?.title} / {list.title}
            </option>
          ))}
        </select>
      </label>
      {!lists.length && (
        <p>No eligible source Lists. Check category mappings and exclusions.</p>
      )}
      {source && (
        <>
          <label>
            Existing Task
            <select
              aria-label="Existing Task"
              value={selected}
              disabled={busy}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Choose a Task</option>
              {available.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </label>
          {!available.length && (
            <p>
              No eligible Tasks in this List. Already planned, completed,
              skipped and scheduled work is excluded.
            </p>
          )}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => setCreating(!creating)}
          >
            Create New Task
          </button>
          {creating && (
            <>
              <p>
                Create in the selected source List; confirm placement separately
                below.
              </p>
              <Capture
                key={source}
                user={owner}
                kind="ordinary"
                parent={source}
                label="New task title"
                select={(id) => {
                  setSelected(id);
                  setCreating(false);
                }}
              />
            </>
          )}
        </>
      )}
      <div className="dialog-actions">
        <button
          disabled={busy || !available.some((t) => t.id === selected)}
          onClick={() => {
            const action = manualPlacementAction(state, selected);
            if (action && lists.some((l) => l.id === source))
              planner.change(
                { action, task_id: selected, block_id: block.id },
                close,
              );
          }}
        >
          Add to Block
        </button>
        <button className="secondary" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </PlannerDialog>
  );
}

export function MoveToBlock({
  assignment,
  blocks,
  planner,
  close,
  restore = false,
  postpone = false,
}: {
  assignment: Assignment;
  blocks: Block[];
  planner: Planner;
  close: () => void;
  restore?: boolean;
  postpone?: boolean;
}) {
  const [destination, setDestination] = useState("");
  const busy = planner.mutation.isPending || planner.mutation.isError;
  const ordered = planner.query.data!.plan!.snapshot.blocks;
  const next = blocks.find(
    (b) =>
      ordered.findIndex((item) => item.id === b.id) >
      ordered.findIndex((item) => item.id === assignment.block_id),
  );
  return (
    <PlannerDialog
      title={`${restore ? "Restore" : postpone ? "Postpone" : "Move"} ${assignment.task.title}`}
      close={close}
      busy={busy}
    >
      <PlannerError planner={planner} />
      <p>
        {restore
          ? "Restore to a compatible Block today using the original assignment."
          : "Move within today. The original automatic charge and source queue remain unchanged."}
      </p>
      {postpone && (
        <>
          <p>
            Another Block today is a move. Tomorrow excludes this work from the
            rest of today without refilling its slot.
          </p>
          <button
            className="secondary"
            disabled={busy || !next}
            onClick={() =>
              next &&
              planner.change(
                {
                  action: "move",
                  task_id: assignment.task_id,
                  block_id: next.id,
                },
                close,
              )
            }
          >
            Next compatible Block
          </button>
          {!next && (
            <p>
              No later compatible Block today. Choose another compatible Block
              or postpone until tomorrow.
            </p>
          )}
        </>
      )}
      <label>
        Destination Block
        <select
          aria-label="Destination Block"
          value={destination}
          disabled={busy}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">Choose a Block</option>
          {blocks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      {!blocks.length && (
        <p>No compatible Block. This work remains postponed.</p>
      )}
      <div className="dialog-actions">
        {postpone && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              planner.change(
                { action: "remove", task_id: assignment.task_id },
                close,
              )
            }
          >
            Postpone {assignment.task.title} until Tomorrow
          </button>
        )}
        <button
          disabled={busy || !blocks.some((b) => b.id === destination)}
          onClick={() =>
            planner.change(
              {
                action: "move",
                task_id: assignment.task_id,
                block_id: destination,
              },
              close,
            )
          }
        >
          {restore ? "Restore to Block" : "Move to Block"}
        </button>
        <button className="secondary" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </PlannerDialog>
  );
}

export function PlanBlock({
  block,
  planner,
  items,
  complete,
  completionPending,
  today,
  date,
}: {
  block: Block;
  planner: Planner;
  items: Item[];
  complete: CompleteTask;
  completionPending: boolean;
  today: boolean;
  date: string;
}) {
  const state = planner.query.data!;
  const plan = state.plan;
  const { preferences, update } = usePresentation();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<Assignment | null>(null);
  const [postponing, setPostponing] = useState<Assignment | null>(null);
  const rows =
    plan?.assignments.filter(
      (a) =>
        a.block_id === block.id &&
        (today
          ? a.disposition === "active" && !a.task.skipped && !a.task.missed
          : true),
    ) ?? [];
  const active = rows.filter((a) => !a.task.completion);
  const completed = rows.filter((a) => a.task.completion);
  const progress = progressAssignments(state, block.id);
  const busy =
    planner.mutation.isPending || planner.mutation.isError || completionPending;
  const key = `block:${date}:${block.id}`;
  const completedKey = `completed:${date}:${block.id}`;
  const compatible = (a: Assignment) =>
    plan!.snapshot.blocks.filter((b) =>
      acceptsList(state, b, a.task.parent_id, plan!.snapshot.blank),
    );
  function row(a: Assignment, index: number, completedRow = false) {
    const canMove = today && !completedRow;
    const destinations = canMove ? compatible(a) : [];
    const canReorder = destinations.some((b) => b.id === block.id);
    return (
      <li
        key={a.id}
        className="plan-task task-card"
        data-plan-block={block.id}
        data-plan-before={a.task_id}
      >
        {canMove && (
          <DragHandle
            label={`Drag ${a.task.title}`}
            selector="[data-plan-block]"
            disabled={busy || !destinations.length}
            drop={(target) => {
              const destination = target.dataset.planBlock;
              const before = target.dataset.planBefore;
              if (
                before !== a.task_id &&
                destinations.some((b) => b.id === destination)
              )
                planner.change({
                  action: "move",
                  task_id: a.task_id,
                  block_id: destination,
                  before,
                });
            }}
          />
        )}
        <TaskCard
          task={a.task}
          date={date}
          pending={completionPending || date < state.today}
          complete={complete}
          actions={
            canMove && (
              <>
                <button
                  disabled={busy || !canReorder || index === 0}
                  onClick={() =>
                    planner.change({
                      action: "move",
                      task_id: a.task_id,
                      block_id: block.id,
                      before: active[index - 1]?.task_id,
                    })
                  }
                >
                  Move {a.task.title} up
                </button>
                <button
                  disabled={busy || !canReorder || index === active.length - 1}
                  onClick={() =>
                    planner.change({
                      action: "move",
                      task_id: a.task_id,
                      block_id: block.id,
                      before: active[index + 2]?.task_id,
                    })
                  }
                >
                  Move {a.task.title} down
                </button>
                <button
                  disabled={busy || !destinations.length}
                  onClick={() => setMoving(a)}
                >
                  Move to another Block
                </button>
                {a.task.recurrence === "mandatory" ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      planner.change({ action: "skip", task_id: a.task_id })
                    }
                  >
                    Skip {a.task.title} today
                  </button>
                ) : (
                  <>
                    <button disabled={busy} onClick={() => setPostponing(a)}>
                      Postpone {a.task.title}
                    </button>
                  </>
                )}
              </>
            )
          }
        />
        <Source assignment={a} items={items} />
        {!today && (
          <p className="task-source">
            {a.disposition === "postponed"
              ? "Postponed"
              : a.task.skipped
                ? "Skipped"
                : a.task.missed
                  ? "Missed"
                  : a.task.completion
                    ? "Completed"
                    : "Unfinished"}
          </p>
        )}
      </li>
    );
  }
  return (
    <section className="panel plan-block" aria-label={block.name}>
      <div className="block-heading">
        <button
          className="secondary block-toggle"
          aria-expanded={preferences.sections[key] !== false}
          onClick={() =>
            update({
              sections: {
                ...preferences.sections,
                [key]: preferences.sections[key] === false,
              },
            })
          }
        >
          <h2>{block.name}</h2>
          <span>{preferences.sections[key] === false ? "+" : "−"}</span>
        </button>
        <span>
          {progress.filter((a) => a.task.completion).length} / {progress.length}{" "}
          completed
        </span>
      </div>
      <p className="muted">
        Automatic target N: {block.n}
        {(block.start || block.end) &&
          ` · ${block.start || "…"} – ${block.end || "…"} (informational)`}
      </p>
      {preferences.sections[key] !== false && (
        <>
          {!active.length && (
            <p className="empty">
              {completed.length
                ? "All caught up in this Block."
                : "No pending Tasks in this Block."}
            </p>
          )}
          <ul className="plan-rows">
            {active.map((a, index) => row(a, index))}
          </ul>
          {completed.length > 0 && (
            <details
              open={preferences.sections[completedKey] === true}
              onToggle={(e) => {
                if (
                  e.currentTarget.open !==
                  (preferences.sections[completedKey] === true)
                )
                  update({
                    sections: {
                      ...preferences.sections,
                      [completedKey]: e.currentTarget.open,
                    },
                  });
              }}
            >
              <summary>Completed ({completed.length})</summary>
              <ul className="plan-rows">
                {completed.map((a, index) => row(a, index, true))}
              </ul>
            </details>
          )}
          {today && (
            <div className="block-add" data-plan-block={block.id}>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setAdding(true)}
              >
                Add Task to {block.name}
              </button>
            </div>
          )}
        </>
      )}
      {adding && (
        <AddToBlock
          block={block}
          planner={planner}
          items={items}
          close={() => setAdding(false)}
        />
      )}
      {moving && (
        <MoveToBlock
          assignment={moving}
          blocks={compatible(moving)}
          planner={planner}
          close={() => setMoving(null)}
        />
      )}
      {postponing && (
        <MoveToBlock
          assignment={postponing}
          blocks={compatible(postponing).filter(
            (b) => b.id !== postponing.block_id,
          )}
          planner={planner}
          postpone
          close={() => setPostponing(null)}
        />
      )}
    </section>
  );
}
