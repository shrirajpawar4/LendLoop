"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { InlineError } from "@/components/ui/ErrorState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { formatDate, formatRange } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { NotificationNote } from "./NotificationNote";

type Incoming = FunctionReturnType<typeof api.requests.listIncoming>[number];

function PendingRow({ r, onDecline }: { r: Incoming; onDecline: () => void }) {
  const approve = useMutation(api.requests.approve);
  const { busy, error, run } = useAction();
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-base font-semibold">{r.toolName}</p>
          <p className="mt-1 text-sm text-muted">requested by {r.borrower.name}</p>
        </div>
        <StatusPill status="pending" />
      </div>
      <p className="text-sm">
        {formatRange(r.startDate, r.endDate)}
        <span className="text-muted"> (return by {formatDate(r.endDate)})</span>
      </p>
      {r.message && <p className="text-sm text-muted">&ldquo;{r.message}&rdquo;</p>}
      <NotificationNote status={r.notification} />
      <InlineError message={error} />
      <div className="flex gap-2">
        <Button size="sm" loading={busy} onClick={() => void run(() => approve({ requestId: r._id }))}>
          Approve
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={onDecline}>
          Decline
        </Button>
      </div>
    </Card>
  );
}

export function IncomingRequests() {
  const incoming = useQuery(api.requests.listIncoming);
  const loans = useQuery(api.loans.listMine);
  const decline = useMutation(api.requests.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const [declineTarget, setDeclineTarget] = useState<{ id: Id<"requests">; label: string } | null>(null);
  const [returnTarget, setReturnTarget] = useState<{ id: Id<"loans">; label: string } | null>(null);

  const loading = incoming === undefined || loans === undefined;
  const activeLoans = loans?.asLender.filter((l) => l.status === "active") ?? [];

  return (
    <>
      <PageHeader title="Incoming requests" description="Neighbors asking to borrow your tools, and tools currently out on loan." />
      {loading ? (
        <ListSkeleton />
      ) : (
        <div className="space-y-10">
          <section aria-labelledby="pending-heading" className="space-y-3">
            <h2 id="pending-heading" className="text-lg font-semibold">
              Waiting for your answer
            </h2>
            {incoming.length === 0 ? (
              <EmptyState
                title="No pending requests"
                description="When a neighbor asks to borrow one of your tools, it will show up here."
                action={
                  <Link href="/my-listings" className={buttonClasses("secondary")}>
                    View my listings
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-3">
                {incoming.map((r) => (
                  <li key={r._id}>
                    <PendingRow
                      r={r}
                      onDecline={() => setDeclineTarget({ id: r._id, label: `${r.borrower.name}'s request for ${r.toolName}` })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="out-heading" className="space-y-3">
            <h2 id="out-heading" className="text-lg font-semibold">
              Out on loan
            </h2>
            {activeLoans.length === 0 ? (
              <p className="text-sm text-muted">Nothing of yours is out on loan right now.</p>
            ) : (
              <ul className="space-y-3">
                {activeLoans.map((l) => (
                  <li key={l._id}>
                    <Card className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        <Link href={`/loans/${l._id}`} className="text-base font-semibold hover:text-accent-ink">
                          {l.toolName}
                        </Link>
                        <p className="text-sm text-muted">
                          with {l.borrower.name}, {formatRange(l.startDate, l.endDate)}
                        </p>
                        <p className="text-sm text-muted">Due back {formatDate(l.endDate)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusPill status={l.displayState} />
                        <Button
                          size="sm"
                          onClick={() => setReturnTarget({ id: l._id, label: `${l.toolName} from ${l.borrower.name}` })}
                        >
                          Mark returned
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      <ConfirmDialog
        open={declineTarget !== null}
        title="Decline this request?"
        description={`${declineTarget?.label ?? "This request"} will be declined and the borrower will be notified.`}
        confirmLabel="Decline"
        destructive
        onConfirm={async () => {
          if (declineTarget) await decline({ requestId: declineTarget.id });
        }}
        onClose={() => setDeclineTarget(null)}
      />
      <ConfirmDialog
        open={returnTarget !== null}
        title="Mark as returned?"
        description={`Confirm you have ${returnTarget?.label ?? "the tool"} back in hand. This can't be undone.`}
        confirmLabel="Mark returned"
        onConfirm={async () => {
          if (returnTarget) await markReturned({ loanId: returnTarget.id });
        }}
        onClose={() => setReturnTarget(null)}
      />
    </>
  );
}
