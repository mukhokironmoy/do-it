import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import type { TaskDetails } from "./api";
import { UndoCompletion } from "./Task";

type Notice = {
  task: TaskDetails;
  confirmedAt: number;
  request: string;
  recovering: boolean;
};
const Feedback = createContext<((task: TaskDetails) => void) | null>(null);
export function useCompletionFeedback() {
  const show = useContext(Feedback);
  if (!show) throw new Error("Completion feedback provider missing");
  return show;
}
function recover(key: string): Notice[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter(
          (notice): notice is Notice =>
            typeof notice?.task?.id === "string" &&
            typeof notice.task.completion?.id === "string" &&
            typeof notice.request === "string" &&
            Number.isFinite(notice.confirmedAt) &&
            (notice.recovering === true ||
              Date.now() - notice.confirmedAt < 5000),
        )
      : [];
  } catch {
    return [];
  }
}
export function CompletionFeedback({
  owner,
  children,
}: {
  owner: string;
  children: ReactNode;
}) {
  const key = "completion-feedback:" + owner;
  const [notices, setNotices] = useState(() => recover(key));
  useLayoutEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(notices));
    } catch {
      /* Keep recovery available in this session. */
    }
  }, [key, notices]);
  function show(task: TaskDetails) {
    if (!task.completion) return;
    setNotices((current) =>
      current.some(
        (notice) => notice.task.completion!.id === task.completion!.id,
      )
        ? current
        : [
            ...current,
            {
              task,
              confirmedAt: Date.now(),
              request: crypto.randomUUID(),
              recovering: false,
            },
          ],
    );
  }
  return (
    <Feedback value={show}>
      {children}
      <div className="completion-toasts">
        {notices.map((notice) => (
          <UndoCompletion
            key={notice.task.completion!.id}
            task={notice.task}
            confirmedAt={notice.confirmedAt}
            requestId={notice.request}
            recovering={notice.recovering}
            started={() =>
              setNotices((current) =>
                current.map((item) =>
                  item === notice ? { ...item, recovering: true } : item,
                ),
              )
            }
            done={() =>
              setNotices((current) =>
                current.filter(
                  (item) =>
                    item.task.completion!.id !== notice.task.completion!.id,
                ),
              )
            }
          />
        ))}
      </div>
    </Feedback>
  );
}
