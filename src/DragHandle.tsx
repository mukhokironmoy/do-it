import { useEffect, useRef } from "react";

export function DragHandle({
  label,
  selector,
  disabled,
  drop,
}: {
  label: string;
  selector: string;
  disabled: boolean;
  drop: (target: HTMLElement) => void;
}) {
  const target = useRef<HTMLElement | null>(null);
  const pointer = useRef<number | null>(null);
  function clear() {
    target.current?.removeAttribute("data-drop-active");
    target.current = null;
    pointer.current = null;
  }
  useEffect(
    () => () => target.current?.removeAttribute("data-drop-active"),
    [],
  );
  return (
    <button
      className="secondary drag-handle touch-none"
      aria-label={label}
      disabled={disabled}
      onKeyDown={(event) => {
        if (event.key === "Escape" && pointer.current !== null) {
          event.currentTarget.releasePointerCapture(pointer.current);
          clear();
        }
      }}
      onPointerDown={(event) => {
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const next =
          document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest<HTMLElement>(selector) ?? null;
        if (next !== target.current) {
          target.current?.removeAttribute("data-drop-active");
          target.current = next;
          next?.setAttribute("data-drop-active", "true");
        }
        const workspace = event.currentTarget.closest(
          ".queue-workspace, .plan-blocks.columns",
        );
        const bounds = workspace?.getBoundingClientRect();
        if (bounds)
          workspace?.scrollBy({
            left:
              event.clientX > bounds.right - 50
                ? 20
                : event.clientX < bounds.left + 50
                  ? -20
                  : 0,
          });
        const planBlock = next?.closest(".plan-block");
        const body =
          (planBlock?.parentElement?.classList.contains("columns") &&
          matchMedia("(min-width: 768px)").matches
            ? planBlock
            : next?.closest(".daily-plan-scroll")) ??
          next?.closest(".board-list")?.querySelector(".list-scroll");
        const vertical = body?.getBoundingClientRect();
        if (vertical)
          body?.scrollBy({
            top:
              event.clientY > vertical.bottom - 40
                ? 20
                : event.clientY < vertical.top + 40
                  ? -20
                  : 0,
          });
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const destination = document
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest<HTMLElement>(selector);
        event.currentTarget.releasePointerCapture(event.pointerId);
        clear();
        if (destination) drop(destination);
      }}
      onPointerCancel={clear}
    >
      Drag
    </button>
  );
}
