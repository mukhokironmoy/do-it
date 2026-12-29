import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import type { Item } from "./api";
import { Presentation, usePreferences } from "./preferences";
import { containModalFocus } from "./dialog";
import { CompletionFeedback } from "./CompletionFeedback";
import { AddTask } from "./AddTask";

// Native top-layer modal supplies focus containment, Escape and inert background.
// A single shell overlay slot can be shared with the overview in ticket 03.
export function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      // Restore after React removes inert from the background in this commit.
      queueMicrotask(() => {
        if (previous?.isConnected) previous.focus();
      });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="navigation-drawer"
      aria-label={title}
      aria-modal="true"
      onKeyDown={containModalFocus}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            close();
        }
      }}
    >
      <div className="drawer-heading">
        <h2>{title}</h2>
        <button className="secondary" onClick={close}>
          Close navigation
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ApplicationShell({
  owner,
  items,
  signOut,
  busy,
  feedback,
  children,
}: {
  owner: string;
  items: Item[];
  signOut: () => void;
  busy: boolean;
  feedback: ReactNode;
  children: ReactNode;
}) {
  const { preferences, update, storageFailed } = usePreferences(owner);
  const [overlay, setOverlay] = useState<"navigation" | "overview" | null>(
    null,
  );
  const [capturing, setCapturing] = useState(false);
  const location = useLocation();
  const settings = location.pathname === "/settings";
  const boardsPage = location.pathname === "/boards";
  const boards = items.filter((item) => item.kind === "board");
  const requestedBoard = new URLSearchParams(location.search).get("board");
  const selected =
    boards.find((board) => board.id === requestedBoard)?.id ?? boards[0]?.id;
  const page = settings ? "Settings" : boardsPage ? "Boards" : "Daily Tasks";
  function navigation(drawer = false) {
    return (
      <nav
        aria-label={drawer ? "Drawer navigation" : "Workspace navigation"}
        onClick={() => setOverlay(null)}
      >
        <NavLink to="/" end title="Daily Tasks">
          <span aria-hidden="true">☷</span>
          <span className="nav-text">Daily Tasks</span>
        </NavLink>
        <NavLink to="/boards" title="Boards">
          <span aria-hidden="true">▥</span>
          <span className="nav-text">Boards</span>
        </NavLink>
        <div className="nav-label">My Boards</div>
        <div className="board-shortcuts">
          {boards.map((board, index) => (
            <Link
              key={board.id}
              to={"/boards?board=" + encodeURIComponent(board.id)}
              title={board.title}
              className={
                boardsPage && selected === board.id
                  ? "board-link selected"
                  : "board-link"
              }
              aria-current={
                boardsPage && selected === board.id ? "page" : undefined
              }
            >
              <span aria-hidden="true">{index + 1}</span>
              <span className="nav-text">{board.title}</span>
            </Link>
          ))}
        </div>
        <Link to="/boards?new=1" title="New Board">
          <span aria-hidden="true">＋</span>
          <span className="nav-text">New Board</span>
        </Link>
        <div className="nav-footer">
          <NavLink to="/settings" title="Settings">
            <span aria-hidden="true">⚙</span>
            <span className="nav-text">Settings</span>
          </NavLink>
          <button
            className="secondary"
            title="Sign out"
            disabled={busy}
            onClick={signOut}
          >
            <span aria-hidden="true">↪</span>
            <span className="nav-text">Sign out</span>
          </button>
        </div>
      </nav>
    );
  }
  return (
    <CompletionFeedback owner={owner}>
      <div
        className={
          "application-shell" + (preferences.collapsed ? " collapsed" : "")
        }
      >
        <a className="skip-link" href="#workspace">
          Skip to workspace
        </a>
        <aside
          className="sidebar"
          inert={overlay !== null}
          aria-hidden={overlay !== null ? true : undefined}
        >
          <div className="brand">
            <span aria-hidden="true">◈</span>
            <span className="nav-text">do-it.</span>
          </div>
          <button
            className="secondary collapse-button"
            aria-label={
              preferences.collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-expanded={!preferences.collapsed}
            onClick={() => update({ collapsed: !preferences.collapsed })}
            title={
              preferences.collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
          >
            ☰
          </button>
          {navigation()}
        </aside>
        <div
          className="workspace-frame"
          inert={overlay !== null}
          aria-hidden={overlay !== null ? true : undefined}
        >
          <header className="workspace-header">
            <button
              className="mobile-menu secondary"
              aria-label="Menu"
              aria-expanded={overlay === "navigation"}
              aria-haspopup="dialog"
              onClick={() => setOverlay("navigation")}
            >
              ☰
            </button>
            <span>{page}</span>
            <span className="workspace-caption">Your personal workspace</span>
            {!settings && items.some((item) => item.kind === "regular") && (
              <button onClick={() => setCapturing(true)}>Add Task</button>
            )}
          </header>
          <main id="workspace" tabIndex={-1} className="workspace-content">
            {capturing && (
              <AddTask
                user={owner}
                items={items}
                board={boardsPage ? selected : undefined}
                close={() => setCapturing(false)}
              />
            )}
            {feedback}
            {settings ? (
              <>
                <h1>Settings</h1>
                <section className="panel appearance">
                  <h2>Appearance</h2>
                  <p className="muted">
                    Preferences stay on this device for your account.
                  </p>
                  <label className="settings-line">
                    Theme
                    <select
                      value={preferences.theme}
                      onChange={(event) =>
                        update({
                          theme: event.target.value as typeof preferences.theme,
                        })
                      }
                    >
                      <option value="system">System</option>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </label>
                  <fieldset>
                    <legend>Accent colour</legend>
                    <div className="accent-options">
                      {(["blue", "green", "purple"] as const).map((accent) => (
                        <button
                          key={accent}
                          className="secondary"
                          aria-pressed={preferences.accent === accent}
                          onClick={() => update({ accent })}
                        >
                          <span
                            className={"accent-dot " + accent}
                            aria-hidden="true"
                          />
                          {accent[0].toUpperCase() + accent.slice(1)}
                          {preferences.accent === accent ? " ✓" : ""}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  {storageFailed && (
                    <p role="alert">
                      Preferences could not be saved on this device. This
                      session still uses your selection.
                    </p>
                  )}
                </section>
              </>
            ) : (
              <Presentation
                value={{
                  owner,
                  preferences,
                  update,
                  storageFailed,
                  overlay,
                  setOverlay,
                }}
              >
                {children}
              </Presentation>
            )}
          </main>
        </div>
        <nav
          className="bottom-navigation"
          aria-label="Mobile navigation"
          inert={overlay !== null}
          aria-hidden={overlay !== null ? true : undefined}
        >
          <NavLink to="/" end>
            <span aria-hidden="true">☷</span>Today
          </NavLink>
          <NavLink to="/boards">
            <span aria-hidden="true">▥</span>Boards
          </NavLink>
          <button
            className="secondary"
            aria-expanded={overlay === "navigation"}
            aria-haspopup="dialog"
            onClick={() => setOverlay("navigation")}
          >
            <span aria-hidden="true">···</span>More
          </button>
        </nav>
        {overlay === "navigation" && (
          <Drawer title="Navigation" close={() => setOverlay(null)}>
            {navigation(true)}
          </Drawer>
        )}
      </div>
    </CompletionFeedback>
  );
}
