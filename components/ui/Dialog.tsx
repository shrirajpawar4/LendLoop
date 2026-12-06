"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  title: string;
  description?: string;
  onClose: () => void;
  /** While true, Esc / backdrop / the close button do nothing (an action is running). */
  busy?: boolean;
  /** "sm": bottom sheet below 640px. "lg": bottom sheet below 1024px (the request sheet). */
  sheetBelow?: "sm" | "lg";
  showClose?: boolean;
  children: ReactNode;
};

const placement = {
  sm: "max-sm:mx-auto max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-xl sm:m-auto sm:max-w-md sm:rounded-lg",
  lg: "max-lg:mx-auto max-lg:mb-0 max-lg:mt-auto max-lg:w-full max-lg:max-w-xl max-lg:rounded-b-none max-lg:rounded-t-xl lg:m-auto lg:max-w-md lg:rounded-lg",
} as const;

/**
 * Modal built on the native <dialog>: showModal() gives a focus trap, inert background, Esc to close and
 * focus restore to the opener. Bottom sheet on phones, centred dialog on larger screens. Mount it only while
 * open (callers render it conditionally), so state inside resets each time.
 */
export function Dialog({ title, description, onClose, busy, sheetBelow = "sm", showClose = true, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // Captured during render (before showModal moves focus). The dialog unmounts on close, so we restore
  // focus to whatever opened it ourselves.
  const [opener] = useState(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Lock page scroll behind the sheet.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (opener?.isConnected) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opener is fixed for the dialog's lifetime
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose();
      }}
      className={`dialog-surface ${placement[sheetBelow]} max-h-[92dvh] w-full overflow-y-auto border border-line bg-panel p-0 text-ink shadow-lg`}
    >
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-h3">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-small text-muted">
                {description}
              </p>
            )}
          </div>
          {showClose && (
            <button
              type="button"
              aria-label="Close"
              disabled={busy}
              onClick={onClose}
              className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
