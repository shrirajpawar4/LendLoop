"use client";

import { useEffect, useId, useRef } from "react";
import { useAction } from "@/lib/useAction";
import { Button } from "./Button";
import { InlineError } from "./ErrorState";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
};

/** Confirmation built on the native <dialog>. Errors from onConfirm are shown inside the dialog. */
export function ConfirmDialog(props: Props) {
  // Inner component mounts only while open, so busy/error state resets each time.
  if (!props.open) return null;
  return <Inner {...props} />;
}

function Inner({ title, description, confirmLabel, destructive, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const { busy, error, run } = useAction();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function confirm() {
    const ok = await run(onConfirm);
    if (ok) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-line bg-panel p-0 text-ink shadow-lg"
    >
      <div className="space-y-4 p-6">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={descId} className="text-sm text-muted">
          {description}
        </p>
        <InlineError message={error} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
