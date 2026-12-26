import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item, type TaskDetails, type Label } from "./api";

type Completed = (task: TaskDetails) => void;
export function TaskCard({
  task,
  completed,
}: {
  task: Item;
  completed: Completed;
}) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const request = useRef<string | null>(null);
  const complete = useMutation({
    mutationFn: async () => {
      request.current ??= crypto.randomUUID();
      return rpc<TaskDetails>("change_task", {
        input: {
          id: task.id,
          request_id: request.current,
          revision: task.revision,
          action: "complete",
        },
      });
    },
    onSuccess: (saved) => {
      completed(saved);
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const checklist = task.checklist ?? [];
  return (
    <>
      <div className="flex items-start gap-2">
        <button
          className="secondary"
          aria-label={"Complete " + task.title}
          disabled={complete.isPending}
          onClick={() => {
            if (checklist.some((c) => !c.checked)) setOpen(true);
            else complete.mutate();
          }}
        >
          &#10003;
        </button>
        <button
          className="secondary flex-1 text-left"
          onClick={() => setOpen(true)}
        >
          {task.title}
        </button>
      </div>
      {(task.description ||
        task.priority !== 0 ||
        checklist.length > 0 ||
        (task.labels?.length ?? 0) > 0) && (
        <div className="mt-2 grid gap-1 text-sm">
          {task.description && (
            <p className="line-clamp-2">{task.description}</p>
          )}
          {task.priority !== 0 && <span>Priority {task.priority}</span>}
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
      {complete.isError && (
        <p role="alert">
          Completion unconfirmed.{" "}
          <button onClick={() => complete.mutate()}>Retry completion</button>{" "}
          <button onClick={() => setOpen(true)}>Reload details</button>
        </p>
      )}
      {open && (
        <TaskEditor
          id={task.id}
          close={() => setOpen(false)}
          completed={completed}
        />
      )}
    </>
  );
}

function TaskEditor({
  id,
  close,
  completed,
}: {
  id: string;
  close: () => void;
  completed: Completed;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const query = useQuery({
    queryKey: ["task", id],
    queryFn: () => rpc<TaskDetails>("task_details", { input: { id } }),
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
      }}
      aria-label="Task details"
      className="panel fixed inset-0 m-auto max-h-[90dvh] w-[min(40rem,95vw)] overflow-y-auto backdrop:bg-black/40"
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
          close={close}
          completed={completed}
        />
      ) : (
        <button onClick={close}>Close</button>
      )}
    </dialog>
  );
}
function Editor({
  initial,
  close,
  completed,
}: {
  initial: TaskDetails;
  close: () => void;
  completed: Completed;
}) {
  const [draft, setDraft] = useState(initial);
  const [labelName, setLabelName] = useState("");
  const [color, setColor] = useState("#008080");
  const [checkTitle, setCheckTitle] = useState("");
  const [saved, setSaved] = useState(false);
  const client = useQueryClient();
  const request = useRef<{
    action: string;
    input: Record<string, unknown>;
  } | null>(null);
  const mutation = useMutation({
    mutationFn: (action: "edit" | "complete") => {
      if (!request.current || request.current.action !== action)
        request.current = {
          action,
          input: {
            id: draft.id,
            request_id: crypto.randomUUID(),
            revision: draft.revision,
            action,
            ...(action === "edit"
              ? {
                  title: draft.title,
                  description: draft.description,
                  priority: draft.priority,
                  labels: draft.labels,
                  checklist: draft.checklist,
                }
              : {}),
          },
        };
      return rpc<TaskDetails>("change_task", { input: request.current.input });
    },
    onSuccess: (result, action) => {
      request.current = null;
      setDraft(result);
      setSaved(true);
      if (action === "complete") {
        completed(result);
        close();
      }
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  function edit(changes: Partial<TaskDetails>) {
    request.current = null;
    setSaved(false);
    setDraft({ ...draft, ...changes });
  }
  function addLabel(label: Label) {
    edit({
      labels: [...draft.labels.filter((l) => l.name !== label.name), label],
    });
  }
  return (
    <form
      className="grid gap-4 mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate("edit");
      }}
    >
      <fieldset className="grid gap-3" disabled={mutation.isPending}>
        <label>
          Title
          <input
            required
            maxLength={250}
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
                edit({ labels: draft.labels.filter((v) => v.name !== l.name) })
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
        <h3>Checklist</h3>
        {draft.checklist.map((c) => (
          <div className="flex items-center gap-2" key={c.id}>
            <label className="flex flex-1 items-center gap-2">
              <input
                className="w-auto"
                type="checkbox"
                checked={c.checked}
                onChange={(e) =>
                  edit({
                    checklist: draft.checklist.map((v) =>
                      v.id === c.id ? { ...v, checked: e.target.checked } : v,
                    ),
                  })
                }
              />
              {c.title}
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
        <button>Save details</button>
        <button
          type="button"
          disabled={!saved || draft.checklist.some((c) => !c.checked)}
          onClick={() => mutation.mutate("complete")}
        >
          Complete Task
        </button>
        <button type="button" className="secondary" onClick={close}>
          Close
        </button>
      </fieldset>
      {mutation.isPending && <p role="status">Saving…</p>}
      {saved && <p role="status">Saved</p>}
      {mutation.isError && (
        <p role="alert">
          Save unconfirmed. Your input is retained.{" "}
          {String(
            (mutation.error as { message?: string }).message ??
              "Check your connection.",
          )}{" "}
          <button
            type="button"
            onClick={() =>
              mutation.mutate(
                request.current?.action === "complete" ? "complete" : "edit",
              )
            }
          >
            Retry save
          </button>{" "}
          <button
            type="button"
            onClick={async () => {
              try {
                const current = await rpc<TaskDetails>("task_details", {
                  input: { id: draft.id },
                });
                request.current = null;
                setDraft({ ...draft, revision: current.revision });
              } catch {
                /* Keep the draft and visible error for another retry. */
              }
            }}
          >
            Load current revision and keep input
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const current = await rpc<TaskDetails>("task_details", {
                  input: { id: draft.id },
                });
                request.current = null;
                setDraft(current);
                setSaved(false);
              } catch {
                /* Keep input on failed reload. */
              }
            }}
          >
            Reload saved details
          </button>
        </p>
      )}
    </form>
  );
}

export function UndoCompletion({
  task,
  done,
}: {
  task: TaskDetails;
  done: () => void;
}) {
  const client = useQueryClient();
  const [request] = useState(() => crypto.randomUUID());
  const undo = useMutation({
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
    },
  });
  return (
    <div role="status" className="panel mb-4">
      Completed {task.title}.{" "}
      <button disabled={undo.isPending} onClick={() => undo.mutate()}>
        Undo
      </button>
      {undo.isError && <p role="alert">Undo unconfirmed. Retry Undo.</p>}
    </div>
  );
}
