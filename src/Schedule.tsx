import type { PlannerState } from "./planner";
import { TaskCard, type CompleteTask } from "./Task";
import type { Item } from "./api";
import { usePresentation } from "./preferences";

export function Schedule({
  entries,
  complete,
  pending,
  date,
  today,
  items,
}: {
  entries: PlannerState["schedule"];
  complete: CompleteTask;
  pending: boolean;
  date: string;
  today: boolean;
  items: Item[];
}) {
  const { preferences, update } = usePresentation();
  return (
    <details
      open={preferences.sections.schedule !== false}
      className="panel schedule"
      aria-label="Schedule for Today"
      onToggle={(event) => {
        if (
          event.currentTarget.open !==
          (preferences.sections.schedule !== false)
        )
          update({
            sections: {
              ...preferences.sections,
              schedule: event.currentTarget.open,
            },
          });
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {today ? "Schedule for Today" : `Schedule for ${date}`}
        {` (${entries.length} pending)`}
      </summary>
      {!entries.length && <p className="mt-3">No dated Tasks for this date.</p>}
      {[false, true].map((missed) => {
        const group = entries.filter((entry) => entry.missed === missed);
        if (!group.length) return null;
        return (
          <div key={String(missed)}>
            {missed && <h2 className="mt-4">Missed</h2>}
            <ul className="grid gap-3 mt-3">
              {group.map(({ task, overdue }) => (
                <li key={task.id} className="plan-task task-card">
                  <TaskCard
                    task={task}
                    complete={complete}
                    pending={pending}
                    date={date}
                  />
                  <p className="task-source">
                    From{" "}
                    {items.find((i) => i.id === task.parent_id)?.title ??
                      "Original List unavailable"}
                  </p>
                  {overdue && (
                    <p className="text-red-800 font-semibold">
                      Overdue Deadline
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </details>
  );
}
