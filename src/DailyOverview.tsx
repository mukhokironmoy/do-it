import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type { Item } from "./api";
import { Schedule } from "./Schedule";
import { TaskCard, type CompleteTask } from "./Task";
import { PlannerDialog } from "./PlannerDialog";
import { MoveToBlock, Source } from "./PlanBlock";
import { restoreDestinations, type Assignment } from "./planner";
import { PlannerSaveStatus, type Planner } from "./PlannerSettings";
import { usePresentation } from "./preferences";

const media = "(min-width: 1024px)";
function subscribe(change: () => void) {
  const query = matchMedia(media);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
export function useDesktopOverview() {
  return useSyncExternalStore(subscribe, () => matchMedia(media).matches);
}

export function DailyOverview({
  planner,
  items,
  date,
  complete,
  pending,
}: {
  planner: Planner;
  items: Item[];
  date: string;
  complete: CompleteTask;
  pending: boolean;
}) {
  const { preferences, update, overlay, setOverlay } = usePresentation();
  const desktop = useDesktopOverview();
  const state = planner.query.data!;
  const [restoring, setRestoring] = useState<Assignment | null>(null);
  const resize = useRef<{ x: number; width: number } | null>(null);
  useEffect(() => () => setOverlay(null), [setOverlay]);
  const postponed =
    state.plan?.assignments.filter(
      (a) => a.disposition === "postponed" && !a.task.completion,
    ) ?? [];
  const shown = desktop && preferences.overviewOpen;
  const close = () =>
    desktop ? update({ overviewOpen: false }) : setOverlay(null);
  function content() {
    return (
      <>
        {!desktop && overlay === "overview" && (
          <PlannerSaveStatus planner={planner} />
        )}
        <Schedule
          entries={state.schedule}
          date={date}
          today={date === state.today}
          pending={pending || date < state.today}
          complete={complete}
          items={items}
        />
        <details
          className="panel postponed"
          open={preferences.sections.postponed !== false}
          onToggle={(e) => {
            if (
              e.currentTarget.open !==
              (preferences.sections.postponed !== false)
            )
              update({
                sections: {
                  ...preferences.sections,
                  postponed: e.currentTarget.open,
                },
              });
          }}
        >
          <summary>Postponed until Tomorrow ({postponed.length})</summary>
          {!postponed.length && (
            <p className="empty">No postponed work for this date.</p>
          )}
          <ul className="plan-rows">
            {postponed.map((a) => {
              const destinations = restoreDestinations(state, a);
              return (
                <li key={a.id} className="plan-task task-card">
                  <TaskCard
                    task={a.task}
                    date={date}
                    pending={pending || date < state.today}
                    complete={complete}
                  />
                  <Source assignment={a} items={items} />
                  {date === state.today &&
                    (destinations.length ? (
                      <button
                        className="secondary"
                        disabled={
                          planner.mutation.isPending || planner.mutation.isError
                        }
                        onClick={() => setRestoring(a)}
                      >
                        Restore {a.task.title}
                      </button>
                    ) : (
                      <p className="muted">
                        No compatible Block today. Remains postponed.
                      </p>
                    ))}
                </li>
              );
            })}
          </ul>
        </details>
        {restoring && (
          <MoveToBlock
            assignment={restoring}
            blocks={restoreDestinations(state, restoring)}
            planner={planner}
            restore
            close={() => setRestoring(null)}
          />
        )}
      </>
    );
  }
  return (
    <>
      {shown && (
        <aside
          aria-label="Daily Overview"
          className="daily-overview"
          style={
            {
              "--overview-width": `${preferences.overviewWidth}px`,
            } as CSSProperties
          }
        >
          <div
            role="separator"
            aria-label="Resize overview"
            aria-orientation="vertical"
            aria-valuemin={260}
            aria-valuemax={480}
            aria-valuenow={preferences.overviewWidth}
            tabIndex={0}
            className="overview-resizer"
            onKeyDown={(e) => {
              const width =
                e.key === "ArrowLeft"
                  ? preferences.overviewWidth + 20
                  : e.key === "ArrowRight"
                    ? preferences.overviewWidth - 20
                    : e.key === "Home"
                      ? 260
                      : e.key === "End"
                        ? 480
                        : null;
              if (width !== null) {
                e.preventDefault();
                update({ overviewWidth: Math.max(260, Math.min(480, width)) });
              }
            }}
            onPointerDown={(e) => {
              resize.current = {
                x: e.clientX,
                width: preferences.overviewWidth,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (resize.current)
                update({
                  overviewWidth: Math.max(
                    260,
                    Math.min(
                      480,
                      resize.current.width + resize.current.x - e.clientX,
                    ),
                  ),
                });
            }}
            onPointerUp={(e) => {
              resize.current = null;
              e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onPointerCancel={() => {
              resize.current = null;
            }}
          />
          <div className="overview-heading">
            <h2>Daily Overview</h2>
            <button className="secondary" onClick={close}>
              Collapse overview
            </button>
          </div>
          <div className="overview-scroll">{content()}</div>
        </aside>
      )}
      {!desktop && overlay === "overview" && (
        <PlannerDialog
          title="Daily Overview"
          drawer
          close={() => setOverlay(null)}
        >
          {content()}
        </PlannerDialog>
      )}
    </>
  );
}
