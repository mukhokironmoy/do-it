import { useState, useSyncExternalStore } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { rpc, type Item, type TaskDetails } from "./api";
import { TaskCard, UndoCompletion } from "./Task";

function subscribe(refresh: () => void) {
  window.addEventListener("draft-change", refresh);
  return () => window.removeEventListener("draft-change", refresh);
}
type Draft = { title: string; id: string; failed?: boolean };
function Capture({
  user,
  kind,
  parent,
  label,
  select,
}: {
  user: string;
  kind: Item["kind"];
  parent?: string;
  label: string;
  select?: (id: string) => void;
}) {
  const storage = "drafts:" + user;
  const slot = parent ?? "board";
  const drafts = (): Record<string, Draft> =>
    JSON.parse(sessionStorage.getItem(storage) ?? "{}");
  const raw = useSyncExternalStore(subscribe, () =>
    sessionStorage.getItem(storage),
  );
  const draft: Draft | undefined = JSON.parse(raw ?? "{}")[slot];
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
    onSuccess: async ({ id }) => {
      if (drafts()[slot]?.id === id) save();
      await client.invalidateQueries({ queryKey: ["workspace"] });
    },
    onError: (_, input) => {
      if (drafts()[slot]?.id === input.id) save({ ...input, failed: true });
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft?.title.trim() && !mutation.isPending)
          mutation.mutate(draft, { onSuccess: ({ id }) => select?.(id) });
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label={label}
          placeholder={label}
          maxLength={250}
          required
          readOnly={mutation.isPending}
          value={draft?.title ?? ""}
          onChange={(e) =>
            save({ title: e.target.value, id: crypto.randomUUID() })
          }
        />
        <button
          disabled={!draft?.title.trim() || mutation.isPending}
          aria-label={draft?.failed ? "Retry" : "Add " + label}
        >
          {mutation.isPending ? "Saving..." : draft?.failed ? "Retry" : "+"}
        </button>
      </div>
      {draft?.failed && (
        <p role="alert">Save unconfirmed. Retry to check and save once.</p>
      )}
    </form>
  );
}
export function Boards({ items, user }: { items: Item[]; user: string }) {
  const [completed, setCompleted] = useState<TaskDetails | null>(null);
  const client = useQueryClient();
  const completion = useMutation({
    mutationFn: (input: {
      id: string;
      revision: number;
      request_id: string;
      action: string;
    }) => rpc<TaskDetails>("change_task", { input }),
    onSuccess: (saved) => {
      setCompleted(saved);
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const complete = (task: Item) => {
    if (!completion.isPending && !completion.isError)
      completion.mutate({
        id: task.id,
        revision: task.revision,
        request_id: crypto.randomUUID(),
        action: "complete",
      });
  };
  const recovery = useMutation({
    mutationFn: () =>
      rpc<TaskDetails>("task_details", {
        input: { id: completion.variables!.id },
      }),
    onSuccess: (task) => {
      if (task.completion) setCompleted(task);
      completion.reset();
      void client.invalidateQueries({ queryKey: ["workspace"] });
    },
  });
  const [params, setParams] = useSearchParams();
  const boards = items.filter((i) => i.kind === "board");
  const current = boards.find((i) => i.id === params.get("board")) ?? boards[0];
  const lists = items.filter((i) => i.parent_id === current?.id);
  const select = (board: string) => setParams({ board });
  return (
    <>
      <h1>Boards</h1>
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
      {completed && (
        <UndoCompletion
          key={completed.completion!.id}
          task={completed}
          done={() => setCompleted(null)}
        />
      )}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <div className="flex gap-2 overflow-x-auto p-1">
          {boards.map((b) => (
            <button
              className="shrink-0"
              key={b.id}
              aria-pressed={b === current}
              onClick={() => select(b.id)}
            >
              {b.title}
            </button>
          ))}
        </div>
        <Capture user={user} kind="board" label="Board name" select={select} />
      </div>
      {!current ? (
        <p>Create a board to start collecting tasks.</p>
      ) : (
        <>
          <h2>{current.title}</h2>
          <div className="flex gap-2 overflow-x-auto">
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
          <div className="flex items-start gap-5 overflow-x-auto py-5">
            {lists.map((list) => (
              <section
                key={list.id}
                aria-labelledby={list.id}
                className="panel"
              >
                <h2 tabIndex={-1} id={list.id}>
                  {list.title}
                </h2>
                <ul className="my-4 grid gap-2">
                  {items
                    .filter((i) => i.parent_id === list.id)
                    .map((task) => (
                      <li key={task.id} className="rounded-xl bg-stone-100 p-4">
                        <TaskCard
                          task={task}
                          complete={complete}
                          pending={completion.isPending || completion.isError}
                        />
                      </li>
                    ))}
                </ul>
                <Capture
                  user={user}
                  kind="ordinary"
                  parent={list.id}
                  label={"Task in " + list.title}
                />
              </section>
            ))}
            <section key={current.id} className="panel">
              <h2 className="mb-4">New Regular List</h2>
              <Capture
                user={user}
                kind="regular"
                parent={current.id}
                label="List name"
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}
