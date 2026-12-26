import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item } from "./api";

export function Organization({ item, items }: { item: Item; items: Item[] }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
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
  const [revision] = useState(item.revision);
  const [board, setBoard] = useState(
    items.find((i) => i.id === item.parent_id)?.parent_id ?? "",
  );
  const [parent, setParent] = useState(item.parent_id ?? "");
  const [before, setBefore] = useState("");
  const [positioned, setPositioned] = useState(false);
  const client = useQueryClient();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const mutation = useMutation({
    mutationFn: (input: Record<string, unknown>) => rpc("organize", { input }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["workspace"] });
      close();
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
      aria-label={"Organize " + item.title}
      onCancel={(e) => {
        e.preventDefault();
        if (!mutation.isPending) close();
      }}
      className="m-auto max-h-[90vh] w-[min(30rem,95vw)] overflow-y-auto rounded-xl p-5"
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate({
            id: item.id,
            revision,
            request_id: crypto.randomUUID(),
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
          disabled={mutation.isPending || mutation.isError}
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
              onClick={() => mutation.mutate(mutation.variables!)}
            >
              Retry organization
            </button>{" "}
            <button
              type="button"
              onClick={() => {
                void client.invalidateQueries({ queryKey: ["workspace"] });
                close();
              }}
            >
              Reload workspace
            </button>
          </p>
        )}
        <button type="button" disabled={mutation.isPending} onClick={close}>
          Cancel
        </button>
      </form>
    </dialog>
  );
}
