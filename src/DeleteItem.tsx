import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rpc, type Item } from "./api";
import { containModalFocus } from "./dialog";

type Impact = {
  id: string;
  revision: number;
  title: string;
  recurring: boolean;
  lists: number;
  tasks: number;
  occurrences: number;
  assignments: number;
  completions: number;
};

export function DeleteItem({ item, close }: { item: Item; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  const preview = useQuery({
    queryKey: ["deletion-impact", item.id],
    queryFn: () =>
      rpc<Impact>("manage_data", { input: { action: "preview", id: item.id } }),
    staleTime: 0,
    gcTime: 0,
  });
  const deletion = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      rpc("manage_data", { input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["workspace"] }),
        client.invalidateQueries({ queryKey: ["planner"] }),
        client.invalidateQueries({ queryKey: ["task"] }),
      ]);
      dismiss();
      document.getElementById("boards-heading")?.focus();
    },
  });
  const impact = preview.data;
  return (
    <dialog
      ref={dialog}
      onKeyDown={containModalFocus}
      aria-label={"Delete " + item.title}
      className="m-auto max-h-[90vh] w-[min(30rem,95vw)] overflow-y-auto rounded-xl p-5"
      onCancel={(e) => {
        e.preventDefault();
        if (!deletion.isPending) dismiss();
      }}
    >
      <div className="grid gap-3">
        <h2>Permanently delete {item.title}?</h2>
        {preview.isPending && <p role="status">Loading deletion impact…</p>}
        {impact && (
          <>
            <p>
              This permanently removes {impact.lists} Lists and {impact.tasks}{" "}
              Tasks, including completed Tasks.
            </p>
            <p>
              History impact: {impact.completions} Completion Records,{" "}
              {impact.occurrences} Task Occurrences and {impact.assignments}{" "}
              assignments will be removed. Affected history totals and rotation
              will be recalculated. Template eligibility and scheduling
              references will be removed.
            </p>
            {impact.recurring && (
              <p>
                This deletes the entire recurring Task definition and all its
                occurrences. To reverse one completion, use Undo.
              </p>
            )}
            <p>This cannot be undone.</p>
            <button
              disabled={
                deletion.isPending ||
                deletion.isError ||
                preview.isFetching ||
                preview.isError
              }
              onClick={() =>
                deletion.mutate({
                  action: "delete",
                  id: item.id,
                  revision: impact.revision,
                  impact,
                  confirmed: true,
                  request_id: crypto.randomUUID(),
                })
              }
            >
              Confirm permanent deletion
            </button>
          </>
        )}
        {preview.isError && (
          <p role="alert">
            Could not load deletion impact. {preview.error.message}{" "}
            <button onClick={() => void preview.refetch()}>
              Retry preview
            </button>
          </p>
        )}
        {deletion.isError && (
          <div role="alert">
            <p>Deletion unconfirmed. {deletion.error.message}</p>
            <button
              disabled={deletion.isPending}
              onClick={() => deletion.mutate(deletion.variables!)}
            >
              Retry deletion
            </button>
            <button
              onClick={() => {
                deletion.reset();
                void preview.refetch();
              }}
            >
              Review current deletion impact
            </button>
          </div>
        )}
        <button disabled={deletion.isPending} onClick={dismiss}>
          Cancel deletion
        </button>
      </div>
    </dialog>
  );
}
