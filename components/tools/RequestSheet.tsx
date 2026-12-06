"use client";

import { useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { RequestForm } from "@/components/requests/RequestForm";

/**
 * Below 1024px: a sticky bottom bar (above the tab bar) whose button opens the request form in a bottom
 * sheet. The sheet is a native modal <dialog>: focus is trapped, Esc and the backdrop close it.
 */
export function RequestSheet({ toolId, toolName, available }: { toolId: Id<"tools">; toolName: string; available: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 px-4 sm:px-6">
        <div className="mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-line bg-panel p-2 shadow-md">
          <p className="min-w-0 flex-1 truncate pl-2 text-small">
            <span className="block truncate font-semibold">{toolName}</span>
            <span className="block text-[0.8125rem] text-muted">{available ? "Available now" : "On loan right now"}</span>
          </p>
          <Button size="lg" className="shrink-0" onClick={() => setOpen(true)} aria-haspopup="dialog">
            Request to borrow
          </Button>
        </div>
      </div>
      {open && (
        <Dialog title="Request to borrow" description={toolName} onClose={() => setOpen(false)} sheetBelow="lg">
          <RequestForm toolId={toolId} />
        </Dialog>
      )}
    </>
  );
}
