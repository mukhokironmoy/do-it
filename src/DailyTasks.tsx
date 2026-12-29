import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item, type TaskDetails } from "./api";
import { TaskCard } from "./Task";
import { useCompletionFeedback } from "./CompletionFeedback";
import {
  BlockEditor,
  PlannerError,
  TemplateOptions,
  TemplateSettings,
  usePlanner,
  type Planner,
} from "./PlannerSettings";
import { assignedTemplate, progressAssignments, type Block } from "./planner";
import { PlannerDialog } from "./PlannerDialog";
import { PlanBlock, Source } from "./PlanBlock";
import { DailyOverview, useDesktopOverview } from "./DailyOverview";
import { usePresentation } from "./preferences";

function DayEditor({
  planner,
  items,
  close,
}: {
  planner: Planner;
  items: Item[];
  close: () => void;
}) {
  const state = planner.query.data!;
  const plan = state.plan!;
  const [draft, setDraft] = useState<Block[]>(plan.snapshot.blocks);
  const busy = planner.mutation.isPending || planner.mutation.isError;
  return (
    <PlannerDialog
      title={`Plan for ${plan.local_date}`}
      close={close}
      busy={busy}
    >
      <PlannerError planner={planner} />
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          planner.change({ action: "edit_day", blocks: draft }, close);
        }}
      >
        <p>
          This date only. Completed work and spent capacity are preserved.
          Existing valid work may remain above a lower N. N=0 does not exclude
          mandatory work.
        </p>
        <fieldset disabled={busy} className="grid gap-4">
          <BlockEditor
            blocks={draft}
            setBlocks={setDraft}
            state={state}
            items={items}
            blank={plan.snapshot.blank}
            dated
          />
          <div className="dialog-actions">
            <button>Apply Changes</button>
            <button className="secondary" type="button" onClick={close}>
              Cancel
            </button>
          </div>
        </fieldset>
      </form>
    </PlannerDialog>
  );
}

function shiftDate(date: string, days: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function DailyTasks({ items }: { items: Item[] }) {
  const [date, setDate] = useState<string>();
  const planner = usePlanner(date, true);
  const { query, change } = planner;
  const [editing, setEditing] = useState<"day" | "templates" | "new" | null>(
    null,
  );
  const { preferences, update, overlay, setOverlay, storageFailed } =
    usePresentation();
  const desktop = useDesktopOverview();
  const showCompletion = useCompletionFeedback();
  const client = useQueryClient();
  const completion = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      rpc<TaskDetails>("change_task", { input }),
    onSuccess: (task) => {
      showCompletion(task);
      void client.invalidateQueries({ queryKey: ["planner"] });
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const state = query.data;
  const plan = state?.plan;
  const day = date ?? state?.today;
  const today = day === state?.today;
  const busy =
    planner.mutation.isPending ||
    planner.mutation.isError ||
    completion.isPending ||
    completion.isError;
  const progress = state ? progressAssignments(state) : [];
  const done = progress.filter((a) => a.task.completion).length;
  const complete = (task: Item) =>
    completion.mutate({
      action: "complete",
      id: task.id,
      revision: task.revision,
      occurrence_id: task.occurrence_id,
      date: task.occurrence_date,
      request_id: crypto.randomUUID(),
    });
  function replaceTemplate(templateId: string | null, clear = false) {
    if (
      today &&
      plan &&
      !window.confirm(
        "Replace today's template? Completed work and spent capacity are preserved. Compatible manual work is retained; incompatible manual work may be postponed. Source Tasks are not deleted.",
      )
    )
      return;
    change({
      action: "override",
      template_id: templateId,
      ...(clear ? { clear: true } : {}),
    });
  }
  const templateId =
    state && day
      ? plan
        ? plan.template_id
        : assignedTemplate(state, day)
      : null;
  const blocks =
    plan?.snapshot.blocks ??
    state?.templates.find((t) => t.id === templateId)?.blocks ??
    [];
  const detached =
    plan?.assignments.filter(
      (a) =>
        !state?.schedule.some((e) => e.task.id === a.task_id) &&
        ((today && (a.task.skipped || a.task.missed)) ||
          (!blocks.some((b) => b.id === a.block_id) &&
            a.disposition !== "postponed")),
    ) ?? [];
  return (
    <div className="daily-page">
      <header className="daily-header">
        <div className="daily-title">
          <h1>Daily Tasks</h1>
          <button
            className="secondary"
            aria-expanded={
              desktop ? preferences.overviewOpen : overlay === "overview"
            }
            onClick={() =>
              desktop
                ? update({ overviewOpen: !preferences.overviewOpen })
                : setOverlay("overview")
            }
          >
            Overview{state ? ` · ${state.schedule.length} pending` : ""}
          </button>
        </div>
        {state && day && (
          <>
            <div className="daily-toolbar">
              <button
                className="secondary"
                aria-label="Previous date"
                disabled={busy}
                onClick={() => setDate(shiftDate(day, -1))}
              >
                ‹
              </button>
              <label>
                Date
                <input
                  type="date"
                  value={day}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value) setDate(e.target.value);
                  }}
                />
              </label>
              <button
                className="secondary"
                aria-label="Next date"
                disabled={busy}
                onClick={() => setDate(shiftDate(day, 1))}
              >
                ›
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setDate(undefined)}
              >
                Today
              </button>
              <label>
                Template for this date
                <select
                  aria-label="Template for this date"
                  value={templateId ?? ""}
                  disabled={busy || day < state.today}
                  onChange={(e) => {
                    if (e.target.value === "__manage") setEditing("templates");
                    else if (e.target.value === "__new") setEditing("new");
                    else replaceTemplate(e.target.value || null);
                  }}
                >
                  <TemplateOptions state={state} />
                  {plan?.template_id &&
                    !state.templates.some((t) => t.id === plan.template_id) && (
                      <option value={plan.template_id}>
                        {plan.snapshot.title} (saved snapshot)
                      </option>
                    )}
                  <option value="__new">New Template…</option>
                  <option value="__manage">Manage Templates…</option>
                </select>
              </label>
              {today && (
                <>
                  <button disabled={busy} onClick={() => setEditing("day")}>
                    Plan
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => change({ action: "refresh" })}
                  >
                    Refresh
                  </button>
                </>
              )}
              <button
                className="secondary"
                disabled={busy || day < state.today}
                onClick={() => replaceTemplate(null, true)}
              >
                Use weekday default
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  void query.refetch();
                  void client.invalidateQueries({ queryKey: ["workspace"] });
                }}
              >
                Synchronize
              </button>
            </div>
            <div className="daily-progress">
              <span aria-label="Block plan progress">
                {done} / {progress.length} completed
              </span>
              <progress
                aria-label="Block plan completion"
                max={progress.length || 1}
                value={done}
              />
              {!progress.length && (
                <span className="muted">No eligible Block work</span>
              )}
              <div className="layout-picker" aria-label="Daily layout">
                <button
                  className="secondary"
                  aria-pressed={preferences.layout === "vertical"}
                  onClick={() => update({ layout: "vertical" })}
                >
                  Vertical
                </button>
                <button
                  className="secondary"
                  aria-pressed={preferences.layout === "columns"}
                  onClick={() => update({ layout: "columns" })}
                >
                  Columns
                </button>
              </div>
            </div>
          </>
        )}
      </header>
      <PlannerError planner={planner} />
      {query.isPending && <p role="status">Loading Daily Plan…</p>}
      {storageFailed && (
        <p role="alert">
          Presentation preferences could not be saved on this device.
        </p>
      )}
      {completion.isError && (
        <p role="alert">
          Completion unconfirmed. {completion.error.message}{" "}
          <button onClick={() => completion.mutate(completion.variables!)}>
            Retry completion
          </button>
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
      {state && day && (
        <>
          <div className="daily-workspace">
            <div className="daily-plan-scroll">
              <p className="plan-caption">
                {plan?.snapshot.title ??
                  state.templates.find((t) => t.id === templateId)?.title ??
                  "Blank day"}{" "}
                · {day}
                {day < state.today
                  ? " · Saved history · planning read-only"
                  : day > state.today
                    ? " · Template structure only"
                    : ""}
              </p>
              {!plan && (
                <p className="panel">
                  No saved Daily Plan. Future dates show template assignments
                  and dated commitments only; ordinary work is planned when the
                  day arrives.
                </p>
              )}
              {!blocks.length && (
                <p className="panel empty">
                  {today
                    ? "Nothing planned for today. Use Plan to add a Block, or select a template."
                    : "No Blocks for this date."}
                </p>
              )}
              <div
                className={`plan-blocks ${preferences.layout === "columns" ? "columns" : ""}`}
              >
                {blocks.map((block) => (
                  <PlanBlock
                    key={`${day}:${block.id}`}
                    block={block}
                    planner={planner}
                    items={items}
                    today={today}
                    date={day}
                    complete={complete}
                    completionPending={busy}
                  />
                ))}
              </div>
              {detached.length > 0 && (
                <details className="panel saved-dispositions">
                  <summary>Saved dispositions</summary>
                  <ul className="plan-rows">
                    {detached.map((a) => (
                      <li key={a.id} className="plan-task task-card">
                        <TaskCard
                          task={a.task}
                          pending={busy || day! < state!.today}
                          complete={complete}
                          date={day}
                        />
                        <Source assignment={a} items={items} />
                        <p>
                          {a.task.skipped
                            ? "Skipped"
                            : a.task.missed
                              ? "Missed"
                              : a.task.completion
                                ? "Completed outside current Blocks"
                                : "Unplaced"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <DailyOverview
              planner={planner}
              items={items}
              date={day}
              complete={complete}
              pending={busy}
            />
          </div>
          {editing === "day" && plan && today && (
            <DayEditor
              key={plan.id}
              planner={planner}
              items={items}
              close={() => setEditing(null)}
            />
          )}
          {(editing === "templates" || editing === "new") && (
            <PlannerDialog
              title="Manage Templates"
              close={() => setEditing(null)}
              busy={planner.mutation.isPending || planner.mutation.isError}
            >
              <PlannerError planner={planner} />
              <TemplateSettings
                planner={planner}
                items={items}
                initialNew={editing === "new"}
              />
            </PlannerDialog>
          )}
        </>
      )}
    </div>
  );
}
