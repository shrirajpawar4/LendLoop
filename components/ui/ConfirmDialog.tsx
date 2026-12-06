"use client";

import { useAction } from "@/lib/useAction";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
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

/** Confirmation: a bottom sheet on phones, a centred dialog elsewhere. Errors from onConfirm show inside. */
export function ConfirmDialog(props: Props) {
  // Inner component mounts only while open, so busy/error state resets each time.
  if (!props.open) return null;
  return <Inner {...props} />;
}

function Inner({ title, description, confirmLabel, destructive, onConfirm, onClose }: Props) {
  const { busy, error, run } = useAction();

  async function confirm() {
    const ok = await run(onConfirm);
    if (ok) onClose();
  }

  return (
    <Dialog title={title} description={description} onClose={onClose} busy={busy} showClose={false}>
      <div className="space-y-4 pt-2">
        <InlineError message={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
