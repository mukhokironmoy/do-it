import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rpc, type TaskDetails } from "./api";
import { usePresentation } from "./preferences";

type Recovery = {
  draft: TaskDetails;
  confirmed: TaskDetails;
  request: Record<string, unknown> | null;
  sent: TaskDetails;
  version: number;
  sentVersion: number;
};
function recover(key: string, id: string): Recovery | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(key) ?? "null",
    ) as Recovery | null;
    return value?.draft?.id === id &&
      value.confirmed?.id === id &&
      Array.isArray(value.draft.checklist) &&
      Array.isArray(value.draft.labels)
      ? value
      : null;
  } catch {
    return null;
  }
}

function editable(task: TaskDetails) {
  return {
    title: task.title,
    description: task.description,
    priority: task.priority,
    labels: task.labels,
    checklist: task.checklist,
    recurrence: task.recurrence,
    deadline: task.deadline,
    due_time: task.due_time,
    scheduled_date: task.scheduled_date,
    scheduled_start: task.scheduled_start,
    scheduled_end: task.scheduled_end,
  };
}
export function useTaskAutosave(initial: TaskDetails) {
  const { owner } = usePresentation();
  const key = "task-draft:" + owner + ":" + initial.id;
  const [recovery] = useState(() => recover(key, initial.id));
  const [draft, setDraft] = useState(recovery?.draft ?? initial);
  const [confirmed, setConfirmed] = useState(recovery?.confirmed ?? initial);
  const [synced, setSynced] = useState(!recovery?.request);
  const [resumed, setResumed] = useState(!!recovery?.request);
  const [storageFailed, setStorageFailed] = useState(false);
  const client = useQueryClient();
  const request = useRef<Record<string, unknown> | null>(
    recovery?.request ?? null,
  );
  const sent = useRef<TaskDetails>(recovery?.sent ?? initial);
  const version = useRef(recovery?.version ?? 0);
  const sentVersion = useRef(recovery?.sentVersion ?? 0);
  const inFlight = useRef(false);
  const dirty =
    JSON.stringify(editable(draft)) !== JSON.stringify(editable(confirmed));
  const invalid = !draft.title.trim()
    ? "Enter a task title."
    : draft.checklist.some((check) => !check.title.trim())
      ? "Enter a subtask title."
      : draft.scheduled_date &&
          (!draft.scheduled_start ||
            !draft.scheduled_end ||
            draft.scheduled_end <= draft.scheduled_start)
        ? "Enter a complete commitment window with end after start."
        : "";
  const mutation = useMutation({
    onSettled: () => {
      inFlight.current = false;
    },
    mutationFn: async () => {
      if (!request.current) {
        sent.current = structuredClone(draft);
        sentVersion.current = version.current;
        request.current = {
          ...editable(sent.current),
          id: draft.id,
          action: "edit",
          revision: confirmed.revision,
          request_id: crypto.randomUUID(),
          occurrence_id: draft.occurrence_id,
          date: draft.occurrence_date,
        };
      }
      setSynced(false);
      const result = await rpc<TaskDetails>("change_task", {
        input: request.current,
      });
      // Keep the original request until both views confirm the write. Replaying
      // after a lost response or failed refetch uses the same immutable payload.
      await Promise.all([
        client.invalidateQueries(
          { queryKey: ["workspace"] },
          { throwOnError: true },
        ),
        client.invalidateQueries(
          { queryKey: ["planner"] },
          { throwOnError: true },
        ),
      ]);
      return result;
    },
    onSuccess: (result) => {
      setConfirmed(result);
      setDraft((latest) =>
        version.current === sentVersion.current
          ? result
          : {
              ...result,
              ...editable(latest),
              revision: result.revision,
              available_labels: result.available_labels,
              labels: latest.labels.map((label) => ({
                ...label,
                revision: result.available_labels.find(
                  (saved) => saved.name === label.name,
                )?.revision,
              })),
            },
      );
      request.current = null;
      setSynced(true);
      setResumed(false);
    },
  });
  function edit(changes: Partial<TaskDetails>) {
    version.current++;
    setDraft((latest) => ({ ...latest, ...changes }));
  }
  const mutate = mutation.mutate;
  const save = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    mutate();
  }, [mutate]);
  useLayoutEffect(() => {
    try {
      if (!dirty && synced) sessionStorage.removeItem(key);
      else
        sessionStorage.setItem(
          key,
          JSON.stringify({
            draft,
            confirmed,
            request: request.current,
            sent: sent.current,
            version: version.current,
            sentVersion: sentVersion.current,
          }),
        );
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [
    key,
    draft,
    confirmed,
    dirty,
    synced,
    mutation.isPending,
    mutation.isError,
  ]);
  useEffect(() => {
    if (!dirty || invalid || mutation.isPending || mutation.isError || resumed)
      return;
    const timer = window.setTimeout(() => save(), 500);
    return () => clearTimeout(timer);
  }, [
    dirty,
    invalid,
    draft,
    mutation.isPending,
    mutation.isError,
    resumed,
    save,
  ]);
  useEffect(() => {
    if (!dirty && synced) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, synced]);
  return {
    draft,
    edit,
    mutation: {
      ...mutation,
      mutate: save,
      isError: mutation.isError || resumed,
      error:
        mutation.error ??
        (resumed
          ? new Error(
              "Recovered an unconfirmed save. Retry to check its original request.",
            )
          : null),
    },
    invalid,
    dirty,
    storageFailed,
    saved: !dirty && synced,
    async reload(keepInput: boolean) {
      const current = await rpc<TaskDetails>("task_details", {
        input: { id: draft.id },
      });
      request.current = null;
      setConfirmed(current);
      version.current++;
      setDraft((latest) =>
        keepInput
          ? {
              ...latest,
              revision: current.revision,
              available_labels: current.available_labels,
              labels: latest.labels.map((label) => ({
                ...label,
                revision: current.available_labels.find(
                  (saved) => saved.name === label.name,
                )?.revision,
              })),
            }
          : current,
      );
      setSynced(true);
      setResumed(false);
      mutation.reset();
    },
  };
}
