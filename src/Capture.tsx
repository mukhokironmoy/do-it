import { useSyncExternalStore } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item } from "./api";
function subscribe(refresh: () => void) {
  window.addEventListener("draft-change", refresh);
  return () => window.removeEventListener("draft-change", refresh);
}
const captures = new Set<string>();
const changed = () => window.dispatchEvent(new Event("draft-change"));
type Draft = {
  title: string;
  id: string;
  failed?: boolean;
  submitted?: boolean;
};
export function Capture({
  user,
  kind,
  parent,
  label,
  select,
  top = false,
}: {
  top?: boolean;
  user: string;
  kind: Item["kind"];
  parent?: string;
  label: string;
  select?: (id: string) => void;
}) {
  const storage = "drafts:" + user;
  const slot = parent ?? "board";
  const lock = storage + ":" + slot;
  const drafts = (): Record<string, Draft> =>
    JSON.parse(sessionStorage.getItem(storage) ?? "{}");
  const raw = useSyncExternalStore(subscribe, () =>
    JSON.stringify([sessionStorage.getItem(storage), captures.has(lock)]),
  );
  const draft: Draft | undefined = JSON.parse(JSON.parse(raw)[0] ?? "{}")[slot];
  function save(value?: Draft) {
    sessionStorage.setItem(
      storage,
      JSON.stringify({ ...drafts(), [slot]: value }),
    );
    window.dispatchEvent(new Event("draft-change"));
  }
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: Draft) =>
      rpc<{ id: string; revision: number }>("capture", {
        request_id: input.id,
        item_kind: kind,
        parent: parent ?? null,
        title: input.title.trim(),
      }),
    onMutate: (input) => {
      captures.add(lock);
      save({ ...input, submitted: true });
      changed();
    },
    onSettled: () => {
      captures.delete(lock);
      changed();
    },
    onSuccess: async ({ id }) => {
      if (drafts()[slot]?.id === id) save();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["workspace"] }),
        client.invalidateQueries({ queryKey: ["planner"] }),
      ]);
    },
    onError: (_, input) => {
      if (drafts()[slot]?.id === input.id)
        save({ ...input, failed: true, submitted: true });
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft?.title.trim() && !captures.has(lock)) {
          captures.add(lock);
          changed();
          mutation.mutate(draft, { onSuccess: ({ id }) => select?.(id) });
        }
      }}
    >
      <div className="capture flex gap-2">
        <input
          aria-label={
            top ? "Task at top of " + label.replace("Task in ", "") : label
          }
          placeholder={kind === "ordinary" ? "+ Add task" : label}
          onKeyDown={(e) => {
            if (
              e.key === "Escape" &&
              !draft?.submitted &&
              !captures.has(lock)
            ) {
              e.preventDefault();
              save();
            }
          }}
          maxLength={250}
          required
          readOnly={captures.has(lock) || draft?.submitted}
          value={draft?.title ?? ""}
          onChange={(e) =>
            save({ title: e.target.value, id: crypto.randomUUID() })
          }
        />
        <button
          disabled={!draft?.title.trim() || captures.has(lock)}
          aria-label={
            draft?.submitted
              ? top
                ? "Retry top capture"
                : "Retry"
              : "Add " +
                (top
                  ? "task at top of " + label.replace("Task in ", "")
                  : label)
          }
        >
          {captures.has(lock) ? "Saving..." : draft?.submitted ? "Retry" : "+"}
        </button>
      </div>
      {draft?.submitted && !captures.has(lock) && (
        <p role="alert">Save unconfirmed. Retry to check and save once.</p>
      )}
    </form>
  );
}
