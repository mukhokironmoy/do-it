import { useLayoutEffect, useRef, useState } from "react";
import type { Item } from "./api";
import { Capture } from "./Capture";
import { containModalFocus } from "./dialog";

export function AddTask({
  items,
  user,
  board,
  close,
}: {
  items: Item[];
  user: string;
  board?: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef(document.activeElement as HTMLElement | null);
  const [source, setSource] = useState("");
  useLayoutEffect(() => {
    dialog.current?.showModal();
    const previous = trigger.current;
    return () => {
      queueMicrotask(() => previous?.isConnected && previous.focus());
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="panel add-task-dialog"
      aria-label="Add Task"
      onKeyDown={containModalFocus}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2>Add Task</h2>
      <label>
        Source List
        <select
          aria-label="Source List"
          required
          value={source}
          onChange={(event) => setSource(event.target.value)}
        >
          <option value="">Choose a List</option>
          {items
            .filter(
              (item) =>
                item.kind === "regular" && (!board || item.parent_id === board),
            )
            .map((list) => (
              <option key={list.id} value={list.id}>
                {items.find((item) => item.id === list.parent_id)?.title} /{" "}
                {list.title}
              </option>
            ))}
        </select>
      </label>
      {source ? (
        <Capture
          key={source}
          user={user}
          kind="ordinary"
          parent={source}
          label="Task title"
        />
      ) : (
        <p className="muted">Choose the source List for this task.</p>
      )}
      <button className="secondary" onClick={close}>
        Close capture
      </button>
    </dialog>
  );
}
