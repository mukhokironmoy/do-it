import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { containModalFocus } from "./dialog";

export function PlannerDialog({
  title,
  close,
  children,
  busy = false,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      queueMicrotask(() => {
        if (previous?.isConnected) previous.focus();
      });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      aria-modal="true"
      className={drawer ? "planner-dialog overview-drawer" : "planner-dialog"}
      onKeyDown={containModalFocus}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="planner-dialog-heading">
        <h2>{title}</h2>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={close}
        >
          Close {drawer ? "overview" : "dialog"}
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
