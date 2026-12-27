import type { PlannerState } from "./planner";
import { TaskCard, type CompleteTask } from "./Task";

export function Schedule({
  entries,
  complete,
  pending,
  date,
  today,
}: {
  entries: PlannerState["schedule"];
  complete: CompleteTask;
  pending: boolean;
  date: string;
  today: boolean;
}) {
  return (
    <details open className="panel schedule" aria-label="Schedule for Today">
      <summary className="cursor-pointer font-semibold">
        {today ? "Schedule for Today" : `Schedule for ${date}`}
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
                <li key={task.id} className="rounded bg-stone-100 p-3">
                  <TaskCard
                    task={task}
                    complete={complete}
                    pending={pending}
                    date={date}
                  />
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
