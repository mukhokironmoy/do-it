import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item } from "./api";
import { DeleteItem } from "./DeleteItem";
import { containModalFocus } from "./dialog";

export function Organization({ item, items }: { item: Item; items: Item[] }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        className="secondary"
        onClick={() => setOpen(true)}
        aria-label={"Organize " + item.title}
      >
        Organize
      </button>
      {open && (
        <Editor
          item={item}
          items={items}
          close={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
      <button
        ref={deleteTrigger}
        className="secondary"
        aria-label={"Delete " + item.title}
        onClick={() => setDeleting(true)}
      >
        Delete
      </button>
      {deleting && (
        <DeleteItem
          item={item}
          close={() => {
            setDeleting(false);
            deleteTrigger.current?.focus();
          }}
        />
      )}
    </>
  );
}
function Editor({
  item,
  items,
  close,
}: {
  item: Item;
  items: Item[];
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(item.title);
  const [revision, setRevision] = useState(item.revision);
  const [board, setBoard] = useState(
    items.find((i) => i.id === item.parent_id)?.parent_id ?? "",
  );
  const [parent, setParent] = useState(item.parent_id ?? "");
  const [before, setBefore] = useState("");
  const [positioned, setPositioned] = useState(false);
  const [listType, setListType] = useState(item.list_type ?? "regular");
  const [allowance, setAllowance] = useState(item.allowance ?? 2);
  const [boundary, setBoundary] = useState(item.boundary ?? "wrap");
  const client = useQueryClient();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  const mutation = useMutation({
    mutationFn: (input: Record<string, unknown>) => rpc("organize", { input }),
    onSuccess: async (_, input) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["workspace"] }),
        client.invalidateQueries({ queryKey: ["planner"] }),
      ]);
      dismiss();
      if (item.kind === "ordinary" && input.parent !== item.parent_id) {
        const destination = document.getElementById(String(input.parent));
        (destination ?? document.getElementById("boards-heading"))?.focus();
      }
    },
  });
  const recovery = useMutation({
    mutationFn: () => rpc<Item[]>("workspace"),
    onSuccess: (saved) => {
      const current = saved.find((i) => i.id === item.id);
      if (!current) return;
      setRevision(current.revision);
      client.setQueryData(["workspace"], saved);
      mutation.reset();
    },
  });
  const destination = item.kind === "ordinary" ? parent : item.parent_id;
  const peers = items.filter(
    (i) =>
      i.kind === item.kind && i.parent_id === destination && i.id !== item.id,
  );
  return (
    <dialog
      ref={dialog}
      onKeyDown={containModalFocus}
      aria-label={"Organize " + item.title}
      onCancel={(e) => {
        e.preventDefault();
        if (!mutation.isPending) dismiss();
      }}
      className="m-auto max-h-[90vh] w-[min(30rem,95vw)] overflow-y-auto rounded-xl p-5"
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const losesRecurrence =
            (item.kind === "regular" &&
              item.list_type === "daily" &&
              listType === "regular") ||
            (item.kind === "ordinary" &&
              !!item.recurrence &&
              items.find((i) => i.id === parent)?.list_type !== "daily");
          if (
            losesRecurrence &&
            !window.confirm("Moving to Regular removes recurrence. Continue?")
          )
            return;
          const losesDates =
            (item.kind === "ordinary" &&
              !!(item.deadline || item.scheduled_date) &&
              items.find((i) => i.id === parent)?.list_type === "daily") ||
            (item.kind === "regular" &&
              listType === "daily" &&
              items.some(
                (i) =>
                  i.parent_id === item.id && (i.deadline || i.scheduled_date),
              ));
          if (
            losesDates &&
            !window.confirm(
              "Moving to Daily removes these dates:\n" +
                (item.kind === "ordinary"
                  ? [item]
                  : items.filter((i) => i.parent_id === item.id)
                )
                  .filter((i) => i.deadline || i.scheduled_date)
                  .map(
                    (i) =>
                      i.title +
                      ": " +
                      [
                        i.deadline
                          ? "Deadline " +
                            i.deadline +
                            (i.due_time ? " " + i.due_time : "")
                          : "",
                        i.scheduled_date
                          ? "Scheduled Commitment " +
                            i.scheduled_date +
                            " " +
                            i.scheduled_start +
                            "–" +
                            i.scheduled_end
                          : "",
                      ]
                        .filter(Boolean)
                        .join("; "),
                  )
                  .join("\n") +
                "\nConvert to rotational Tasks and continue?",
            )
          )
            return;
          mutation.mutate({
            id: item.id,
            revision,
            request_id: crypto.randomUUID(),
            confirm_recurrence_loss: losesRecurrence,
            confirm_date_loss: losesDates,
            ...(item.kind === "regular"
              ? {
                  action: "daily_list",
                  list_type: listType,
                  allowance,
                  boundary,
                }
              : {}),
            ...(item.kind !== "ordinary" ? { title } : {}),
            ...(item.kind === "ordinary" ? { parent } : {}),
            ...(positioned || item.kind === "ordinary"
              ? { before: before || null }
              : {}),
          });
        }}
      >
        <h2>Organize {item.title}</h2>
        <fieldset
          disabled={
            mutation.isPending || mutation.isError || recovery.isPending
          }
          className="grid gap-3"
        >
          {item.kind !== "ordinary" && (
            <label>
              Name
              <input
                required
                maxLength={250}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          )}
          {item.kind === "ordinary" && (
            <>
              <label>
                Destination Board
                <select
                  value={board}
                  onChange={(e) => {
                    setBoard(e.target.value);
                    setParent("");
                    setBefore("");
                  }}
                >
                  {items
                    .filter((i) => i.kind === "board")
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Destination List
                <select
                  required
                  value={parent}
                  onChange={(e) => {
                    setParent(e.target.value);
                    setBefore("");
                  }}
                >
                  <option value="">Choose a List</option>
                  {items
                    .filter(
                      (i) => i.kind === "regular" && i.parent_id === board,
                    )
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.title}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {item.kind === "regular" && (
            <>
              <label>
                List type
                <select
                  aria-label="List type"
                  value={listType}
                  onChange={(e) =>
                    setListType(e.target.value as "daily" | "regular")
                  }
                >
                  <option value="regular">Regular</option>
                  <option value="daily">Daily</option>
                </select>
              </label>
              {listType === "daily" && (
                <>
                  <label>
                    Rotational allowance
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={allowance}
                      onChange={(e) => setAllowance(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Cycle boundary
                    <select
                      aria-label="Cycle boundary"
                      value={boundary}
                      onChange={(e) =>
                        setBoundary(e.target.value as "wrap" | "finish-cycle")
                      }
                    >
                      <option value="wrap">Wrap</option>
                      <option value="finish-cycle">Finish cycle</option>
                    </select>
                  </label>
                </>
              )}
            </>
          )}
          <label>
            Position
            <select
              value={before}
              onChange={(e) => {
                setBefore(e.target.value);
                setPositioned(true);
              }}
            >
              <option value="">
                {item.kind === "ordinary" || positioned
                  ? "Append to end"
                  : "Keep current position"}
              </option>
              {peers.map((i) => (
                <option key={i.id} value={i.id}>
                  Before {i.title}
                </option>
              ))}
            </select>
          </label>
          {item.kind !== "ordinary" && (
            <button
              type="button"
              onClick={() => {
                setBefore("");
                setPositioned(true);
              }}
            >
              Move to end
            </button>
          )}
          <button disabled={item.kind === "ordinary" && !parent}>
            Save organization
          </button>
        </fieldset>
        {mutation.isError && (
          <p role="alert">
            Save unconfirmed. {mutation.error.message}{" "}
            <button
              type="button"
              disabled={recovery.isPending || mutation.isPending}
              onClick={() => mutation.mutate(mutation.variables!)}
            >
              Retry organization
            </button>{" "}
            <button
              type="button"
              disabled={recovery.isPending || mutation.isPending}
              onClick={() => recovery.mutate()}
            >
              Load current revision and keep input
            </button>
          </p>
        )}
        {recovery.isError && (
          <p role="alert">
            Could not reload workspace. {recovery.error.message}
          </p>
        )}
        <button
          type="button"
          disabled={mutation.isPending || recovery.isPending}
          onClick={dismiss}
        >
          Cancel
        </button>
      </form>
    </dialog>
  );
}
