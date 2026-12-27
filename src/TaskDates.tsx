import type { Item } from "./api";

export function TaskDates({ task, date }: { task: Item; date?: string }) {
  return (
    <div className="text-sm">
      {task.scheduled_date && (
        <p>
          {task.scheduled_date} · {task.scheduled_start?.slice(0, 5)}–
          {task.scheduled_end?.slice(0, 5)}
        </p>
      )}
      {task.deadline && (
        <p>
          {task.deadline} ·{" "}
          {task.due_time
            ? `Before ${task.due_time.slice(0, 5)}`
            : task.deadline === date
              ? "Due today"
              : "Deadline"}
        </p>
      )}
    </div>
  );
}
