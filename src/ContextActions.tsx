import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function ContextActions({
  title,
  children,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const anchorPosition = useRef<{ left: number; top: number } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function dismiss(event: Event) {
      if (panel.current?.contains(event.target as Node)) return;
      const anchor = trigger.current?.getBoundingClientRect();
      const saved = anchorPosition.current;
      // A queued scroll event from revealing the trigger can arrive after the
      // menu opens. Dismiss only if the anchor actually moved since opening.
      if (
        event.type === "resize" ||
        !anchor ||
        !saved ||
        anchor.left !== saved.left ||
        anchor.top !== saved.top
      )
        panel.current?.hidePopover();
    }
    window.addEventListener("resize", dismiss);
    document.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("scroll", dismiss, true);
    };
  }, []);
  return (
    <>
      <button
        ref={trigger}
        disabled={disabled}
        className="secondary task-actions-trigger"
        aria-label={"Task actions for " + title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const menu = panel.current!;
          if (menu.matches(":popover-open")) {
            menu.hidePopover();
            return;
          }
          menu.showPopover();
          const anchor = trigger.current!.getBoundingClientRect();
          anchorPosition.current = { left: anchor.left, top: anchor.top };
          const size = menu.getBoundingClientRect();
          menu.style.left =
            Math.max(8, Math.min(anchor.left, innerWidth - size.width - 8)) +
            "px";
          menu.style.top =
            Math.max(
              8,
              Math.min(anchor.bottom + 4, innerHeight - size.height - 8),
            ) + "px";
          menu
            .querySelector<HTMLButtonElement>("button:not(:disabled)")
            ?.focus({ preventScroll: true });
        }}
      >
        ···
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={"Task actions for " + title}
        className="context-actions"
        onToggle={(event) => setOpen(event.newState === "open")}
        onClick={(event) => {
          if (!event.currentTarget.contains(event.target as Node)) return;
          if ((event.target as HTMLElement).closest("button"))
            panel.current?.hidePopover();
        }}
        onKeyDown={(event) => {
          if (!event.currentTarget.contains(event.target as Node)) return;
          if (event.key === "Tab") {
            panel.current?.hidePopover();
            trigger.current?.focus({ preventScroll: true });
            return;
          }
          const buttons = Array.from(
            panel.current!.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            ),
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const next =
            event.key === "ArrowDown"
              ? (index + 1) % buttons.length
              : event.key === "ArrowUp"
                ? (index - 1 + buttons.length) % buttons.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? buttons.length - 1
                    : null;
          if (next !== null) {
            event.preventDefault();
            buttons[next]?.focus({ preventScroll: true });
          }
        }}
      >
        {children}
      </div>
    </>
  );
}
