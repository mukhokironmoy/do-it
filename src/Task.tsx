import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item, type TaskDetails, type Label } from "./api";
import { TaskDates } from "./TaskDates";
import { containModalFocus } from "./dialog";
import { Organization } from "./Organization";
import type { PlannerState } from "./planner";
import { ContextActions } from "./ContextActions";
import { useTaskAutosave } from "./useTaskAutosave";

export type CompleteTask = (task: Item) => void;
export function TaskCard({
  task,
  complete,
  pending,
  date,
  actions,
}: {
  task: Item;
  complete: CompleteTask;
  pending: boolean;
  date?: string;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const checklist = task.checklist ?? [];
  return (
    <>
      <div className="flex items-start gap-2">
        <button
          className="secondary"
          aria-label={"Complete " + task.title}
          disabled={pending || !!task.completion || task.skipped}
          onClick={() => {
            if (checklist.some((c) => !c.checked)) setOpen(true);
            else complete(task);
          }}
        >
          &#10003;
        </button>
        <button
          className="task-title flex-1"
          disabled={pending}
          onClick={() => setOpen(true)}
        >
          {task.title}
        </button>
      </div>
      <ContextActions title={task.title} disabled={pending}>
        <button
          className="secondary"
          disabled={pending}
          onClick={() => setOpen(true)}
        >
          Edit task
        </button>
        <button
          className="secondary"
          disabled={pending || !!task.completion || task.skipped}
          onClick={() => {
            if (checklist.some((check) => !check.checked)) setOpen(true);
            else complete(task);
          }}
        >
          Complete task
        </button>
        {actions}
      </ContextActions>
      <TaskDates task={task} date={date} />
      {task.recurrence && (
        <p className="text-sm">
          {task.recurrence === "mandatory" ? "Mandatory daily" : "Rotational"}
          {task.completion
            ? date
              ? " · Completed"
              : " · Completed today"
            : task.skipped
              ? date
                ? " · Skipped"
                : " · Skipped today"
              : ""}
        </p>
      )}
      {!task.recurrence && task.completion && (
        <p className="text-sm">{date ? "Completed" : "Completed today"}</p>
      )}
      {(task.description ||
        !!task.priority ||
        checklist.length > 0 ||
        (task.labels?.length ?? 0) > 0) && (
        <div className="mt-2 grid gap-1 text-sm">
          {task.description && (
            <span aria-label="Has description" title="Has description">
              {"\u2261"}
            </span>
          )}
          {!!task.priority && <span>Priority {task.priority}</span>}
          {checklist.length > 0 && (
            <span>
              {checklist.filter((c) => c.checked).length}/{checklist.length}{" "}
              done
            </span>
          )}
          <div className="flex flex-wrap gap-1">
            {task.labels?.map((l) => (
              <span
                key={l.name}
                className="rounded border-l-8 bg-white px-2"
                style={{ borderColor: l.color }}
              >
                {l.name}
              </span>
            ))}
          </div>
        </div>
      )}
      {open && (
        <TaskEditor
          id={task.id}
          close={() => setOpen(false)}
          complete={complete}
        />
      )}
    </>
  );
}

function TaskEditor({
  id,
  close,
  complete,
}: {
  id: string;
  close: () => void;
  complete: CompleteTask;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  const query = useQuery({
    queryKey: ["task", id],
    queryFn: () => rpc<TaskDetails>("task_details", { input: { id } }),
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <dialog
      ref={dialog}
      onKeyDown={containModalFocus}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (cancel.current) cancel.current();
        else dismiss();
      }}
      aria-label="Task details"
      className="panel task-editor-dialog"
    >
      <h2>Task details</h2>
      {query.isPending && <p role="status">Loading details…</p>}
      {query.isError && (
        <p role="alert">
          Details could not load.{" "}
          <button onClick={() => query.refetch()}>Retry details</button>
        </p>
      )}
      {query.data ? (
        <Editor
          key={id}
          initial={query.data}
          cancel={cancel}
          close={dismiss}
          complete={complete}
        />
      ) : (
        <button onClick={dismiss}>Close</button>
      )}
    </dialog>
  );
}
function Editor({
  initial,
  cancel,
  close,
  complete,
}: {
  initial: TaskDetails;
  cancel: { current: (() => void) | null };
  close: () => void;
  complete: CompleteTask;
}) {
  const { draft, edit, mutation, invalid, saved, reload, storageFailed } =
    useTaskAutosave(initial);
  const [labelName, setLabelName] = useState("");
  const [color, setColor] = useState("#008080");
  const [checkTitle, setCheckTitle] = useState("");
  const [recoveryMode, setRecoveryMode] = useState<
    "revision" | "reload" | null
  >(null);
  const [closing, setClosing] = useState(false);
  const recovering = recoveryMode !== null;
  const client = useQueryClient();
  const items = client.getQueryData<Item[]>(["workspace"]) ?? [];
  const source = items.find((item) => item.id === draft.parent_id);
  const sourceQuery = useQuery({
    queryKey: ["planner", "task-source"],
    queryFn: () => rpc<PlannerState>("planner", { input: { action: "read" } }),
  });
  const planning = sourceQuery.data;
  const category =
    planning?.categories.find(
      (item) =>
        item.id ===
        planning.mappings.find((mapping) => mapping.list_id === source?.id)
          ?.category,
    )?.title ??
    (sourceQuery.isPending
      ? "Loading category…"
      : sourceQuery.isError
        ? "Category unavailable"
        : "Unmapped");
  useEffect(() => {
    if (closing && saved && !mutation.isPending && !recovering) close();
  }, [closing, saved, mutation.isPending, recovering, close]);
  function requestClose() {
    if (saved && !mutation.isPending) close();
    else {
      setClosing(true);
      if (!invalid && !mutation.isPending && !mutation.isError && !recovering)
        mutation.mutate();
    }
  }
  useEffect(() => {
    cancel.current = requestClose;
    return () => {
      cancel.current = null;
    };
  });
  function addLabel(label: Label) {
    edit({
      labels: [
        ...draft.labels.filter((l) => l.name !== label.name),
        {
          ...draft.available_labels.find((l) => l.name === label.name),
          ...label,
        },
      ],
    });
  }
  return (
    <div
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          (event.target as HTMLElement).closest("dialog") ===
            event.currentTarget.closest("dialog")
        ) {
          event.preventDefault();
          requestClose();
        }
      }}
    >
      <div className="editor-toolbar">
        <p role="status" className="editor-save-state">
          {mutation.isPending
            ? "Saving…"
            : saved
              ? "Saved"
              : mutation.isError
                ? mutation.error?.message.includes("Conflict")
                  ? "Conflict — input retained"
                  : "Save failed — input retained"
                : invalid
                  ? "Check fields"
                  : "Changes waiting to save..."}
        </p>
        <button
          type="button"
          disabled={
            recovering ||
            !saved ||
            !!invalid ||
            mutation.isPending ||
            draft.checklist.some((c) => !c.checked)
          }
          onClick={() => {
            complete(draft);
            close();
          }}
        >
          Complete Task
        </button>
        <Organization
          item={draft}
          items={items}
          disabled={!saved || mutation.isPending || recovering}
        />
        <button type="button" className="secondary" onClick={requestClose}>
          Close
        </button>
      </div>
      <form
        className="task-editor-form grid gap-4 mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!recovering && !invalid && !mutation.isPending) mutation.mutate();
        }}
      >
        <p className="muted">
          {items.find((item) => item.id === source?.parent_id)?.title} /{" "}
          {source?.title ?? "Source List"}
        </p>
        {sourceQuery.isError && (
          <button type="button" onClick={() => sourceQuery.refetch()}>
            Retry category
          </button>
        )}
        <p className="muted">
          {source?.list_type === "daily" ? "Daily" : "Regular"} · {category}
        </p>
        {draft.recurrence && (
          <p className="muted">
            Editing the shared definition and progress for occurrence{" "}
            {draft.occurrence_date ?? draft.occurrence_id}. Previous completed
            occurrences stay unchanged.
          </p>
        )}
        <fieldset className="grid gap-3" disabled={recoveryMode === "reload"}>
          <div className="editor-columns">
            <section className="editor-main grid gap-3">
              {invalid && <p role="alert">{invalid}</p>}
              <label>
                Title
                <textarea
                  className="task-title-input"
                  aria-label="Title"
                  rows={3}
                  required
                  maxLength={250}
                  autoFocus
                  value={draft.title}
                  onChange={(e) => edit({ title: e.target.value })}
                />
              </label>
              <label>
                Description
                <textarea
                  aria-label="Description"
                  className="w-full rounded border p-3"
                  value={draft.description}
                  onChange={(e) => edit({ description: e.target.value })}
                />
              </label>
              <h3>Checklist</h3>
              <p className="muted">
                {draft.checklist.filter((check) => check.checked).length}/
                {draft.checklist.length} subtasks complete
              </p>
              {draft.checklist.map((c) => (
                <div className="subtask-row" key={c.id}>
                  <label className="subtask-check">
                    <input
                      className="w-auto"
                      type="checkbox"
                      checked={c.checked}
                      onChange={(e) =>
                        edit({
                          checklist: draft.checklist.map((v) =>
                            v.id === c.id
                              ? { ...v, checked: e.target.checked }
                              : v,
                          ),
                        })
                      }
                    />
                    <span className="sr-only">{c.title}</span>
                  </label>
                  <input
                    aria-label={"Checklist title " + c.title}
                    value={c.title}
                    required
                    maxLength={250}
                    onChange={(e) =>
                      edit({
                        checklist: draft.checklist.map((v) =>
                          v.id === c.id ? { ...v, title: e.target.value } : v,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label={"Remove " + c.title}
                    onClick={() =>
                      edit({
                        checklist: draft.checklist.filter((v) => v.id !== c.id),
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              <label>
                Checklist item
                <input
                  maxLength={250}
                  value={checkTitle}
                  onChange={(e) => setCheckTitle(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!checkTitle.trim()}
                onClick={() => {
                  edit({
                    checklist: [
                      ...draft.checklist,
                      {
                        id: crypto.randomUUID(),
                        title: checkTitle.trim(),
                        checked: false,
                      },
                    ],
                  });
                  setCheckTitle("");
                }}
              >
                Add checklist item
              </button>
            </section>
            <details open className="editor-properties">
              <summary>Properties</summary>
              <div className="grid gap-3">
                {" "}
                {draft.recurrence && (
                  <label>
                    Recurrence
                    <select
                      aria-label="Recurrence"
                      value={draft.recurrence}
                      onChange={(e) =>
                        edit({
                          recurrence: e.target.value as
                            "mandatory" | "rotational",
                        })
                      }
                    >
                      <option value="rotational">Rotational</option>
                      <option value="mandatory">Mandatory daily</option>
                    </select>
                  </label>
                )}
                {!draft.recurrence && (
                  <fieldset className="grid gap-3">
                    <legend>Deadline and Scheduled Commitment</legend>
                    <label>
                      Deadline
                      <input
                        type="date"
                        value={draft.deadline ?? ""}
                        onChange={(e) =>
                          edit({
                            deadline: e.target.value || null,
                            ...(!e.target.value ? { due_time: null } : {}),
                          })
                        }
                      />
                    </label>
                    <label>
                      Due time
                      <input
                        type="time"
                        disabled={!draft.deadline}
                        value={draft.due_time ?? ""}
                        onChange={(e) =>
                          edit({ due_time: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      Scheduled date
                      <input
                        type="date"
                        value={draft.scheduled_date ?? ""}
                        onChange={(e) =>
                          edit({
                            scheduled_date: e.target.value || null,
                            ...(!e.target.value
                              ? { scheduled_start: null, scheduled_end: null }
                              : {}),
                          })
                        }
                      />
                    </label>
                    <label>
                      Scheduled start
                      <input
                        type="time"
                        required={!!draft.scheduled_date}
                        disabled={!draft.scheduled_date}
                        value={draft.scheduled_start ?? ""}
                        onChange={(e) =>
                          edit({ scheduled_start: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      Scheduled end
                      <input
                        type="time"
                        required={!!draft.scheduled_date}
                        disabled={!draft.scheduled_date}
                        value={draft.scheduled_end ?? ""}
                        onChange={(e) =>
                          edit({ scheduled_end: e.target.value || null })
                        }
                      />
                    </label>
                  </fieldset>
                )}
                <label>
                  Priority
                  <input
                    type="number"
                    step="any"
                    required
                    value={draft.priority}
                    onChange={(e) => edit({ priority: Number(e.target.value) })}
                  />
                </label>
                <h3>Labels</h3>
                <div className="flex flex-wrap gap-2">
                  {draft.labels.map((l) => (
                    <button
                      type="button"
                      className="secondary border-l-8"
                      style={{ borderColor: l.color }}
                      key={l.name}
                      aria-label={"Remove label " + l.name}
                      onClick={() =>
                        edit({
                          labels: draft.labels.filter((v) => v.name !== l.name),
                        })
                      }
                    >
                      {l.name} ×
                    </button>
                  ))}
                </div>
                <label>
                  Reusable label
                  <select
                    aria-label="Reusable label"
                    className="w-full border rounded p-3"
                    value=""
                    onChange={(e) => {
                      const l = draft.available_labels.find(
                        (l) => l.name === e.target.value,
                      );
                      if (l) addLabel(l);
                    }}
                  >
                    <option value="">Select a label</option>
                    {draft.available_labels.map((l) => (
                      <option key={l.name}>{l.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Label name
                  <input
                    maxLength={80}
                    value={labelName}
                    onChange={(e) => setLabelName(e.target.value)}
                  />
                </label>
                <label>
                  Label color
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={!labelName.trim()}
                  onClick={() => {
                    addLabel({ name: labelName.trim(), color });
                    setLabelName("");
                  }}
                >
                  Add label
                </button>
              </div>
            </details>
          </div>
          {closing && (!saved || mutation.isPending) && (
            <p role="status">
              Keep this editor open until changes are confirmed. Correct invalid
              fields or retry the save.
            </p>
          )}
        </fieldset>
        {storageFailed && (
          <p role="alert">
            Draft recovery storage is unavailable. Keep this editor open until
            Saved.
          </p>
        )}
        {mutation.isError && (
          <p role="alert">
            Save unconfirmed. Your input is retained.{" "}
            {String(
              (mutation.error as { message?: string }).message ??
                "Check your connection.",
            )}{" "}
            <button
              type="button"
              disabled={recovering || mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              Retry save
            </button>{" "}
            <button
              type="button"
              disabled={recovering}
              onClick={async () => {
                if (
                  !window.confirm(
                    "Overwrite the current saved version with your retained input?",
                  )
                )
                  return;
                setRecoveryMode("revision");
                try {
                  await reload(true);
                } catch {
                  /* Keep the draft and visible error for another retry. */
                } finally {
                  setRecoveryMode(null);
                }
              }}
            >
              Load current revision and keep input
            </button>
            <button
              type="button"
              disabled={recovering}
              onClick={async () => {
                setRecoveryMode("reload");
                try {
                  await reload(false);
                } catch {
                  /* Keep input on failed reload. */
                } finally {
                  setRecoveryMode(null);
                }
              }}
            >
              Reload saved details
            </button>
          </p>
        )}
      </form>
    </div>
  );
}

export function UndoCompletion({
  task,
  done,
  confirmedAt,
  requestId,
  recovering = false,
  started,
}: {
  task: TaskDetails;
  done: () => void;
  confirmedAt?: number;
  requestId?: string;
  recovering?: boolean;
  started?: () => void;
}) {
  const client = useQueryClient();
  const [request] = useState(() => requestId ?? crypto.randomUUID());
  const [at] = useState(() => confirmedAt ?? Date.now());
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.max(0, 5000 - (Date.now() - at)),
    );
    return () => clearTimeout(timer);
  }, [at]);
  const undo = useMutation({
    onMutate: () => started?.(),
    mutationFn: () =>
      rpc("change_task", {
        input: {
          id: task.id,
          request_id: request,
          action: "undo",
          completion_id: task.completion!.id,
        },
      }),
    onSuccess: () => {
      done();
      void client.invalidateQueries({ queryKey: ["workspace"] });
      void client.invalidateQueries({ queryKey: ["planner"] });
    },
  });
  useEffect(() => {
    if (expired && !undo.isPending && !undo.isError && !recovering) done();
  }, [expired, undo.isPending, undo.isError, recovering, done]);
  return (
    <div
      role="status"
      aria-label={"Completion: " + task.title}
      className="panel mb-4"
    >
      Completed {task.title}.{" "}
      <button disabled={undo.isPending} onClick={() => undo.mutate()}>
        Undo
      </button>
      {!recovering && !undo.isPending && !undo.isError && (
        <button
          className="secondary"
          aria-label={"Dismiss completion for " + task.title}
          onClick={done}
        >
          ×
        </button>
      )}
      {(undo.isError || (recovering && !undo.isPending)) && (
        <p role="alert">Undo unconfirmed. Retry Undo.</p>
      )}
    </div>
  );
}
