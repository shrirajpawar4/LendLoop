"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill, TrustedBadge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { formatDate, formatRange } from "@/lib/dates";
import { NotificationNote } from "./NotificationNote";

export function MyRequests() {
  const requests = useQuery(api.requests.listMine);
  const loans = useQuery(api.loans.listMine);
  const cancel = useMutation(api.requests.cancel);
  const [target, setTarget] = useState<{ id: Id<"requests">; toolName: string } | null>(null);

  const loading = requests === undefined || loans === undefined;
  const stateByLoan = new Map(loans?.asBorrower.map((l) => [l._id, l.displayState]));

  return (
    <>
      <PageHeader title="My requests" description="Tools you've asked to borrow, and where each one stands." />
      {loading ? (
        <ListSkeleton />
      ) : requests.length === 0 ? (
        <EmptyState
          title="No requests yet"
          description="Find something you need and ask your neighbor. Requests show up here."
          action={
            <Link href="/dashboard" className={buttonClasses("primary")}>
              Browse tools
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => {
            const loanState = r.loanId ? stateByLoan.get(r.loanId) : undefined;
            return (
              <li key={r._id}>
                <Card className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      {r.toolDeleted ? (
                        <p className="text-base font-semibold text-muted">Deleted tool</p>
                      ) : (
                        <Link href={`/tools/${r.toolId}`} className="text-base font-semibold hover:text-accent-ink">
                          {r.toolName}
                        </Link>
                      )}
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                        from {r.lender.name}
                        {r.lender.isTrustedLender && <TrustedBadge />}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={r.status} />
                      {loanState && <StatusPill status={loanState} />}
                    </div>
                  </div>
                  <p className="text-sm">
                    {formatRange(r.startDate, r.endDate)}
                    <span className="text-muted"> (return by {formatDate(r.endDate)})</span>
                  </p>
                  {r.message && <p className="text-sm text-muted">&ldquo;{r.message}&rdquo;</p>}
                  <NotificationNote status={r.notification} />
                  {(r.status === "pending" || r.loanId) && (
                    <div className="flex gap-2">
                      {r.status === "pending" && (
                        <Button variant="secondary" size="sm" onClick={() => setTarget({ id: r._id, toolName: r.toolName })}>
                          Cancel request
                        </Button>
                      )}
                      {r.loanId && (
                        <Link href={`/loans/${r.loanId}`} className={buttonClasses("secondary", "sm")}>
                          View loan
                        </Link>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={target !== null}
        title="Cancel this request?"
        description={`Your request for ${target?.toolName ?? "this tool"} will be withdrawn. You can always send a new one.`}
        confirmLabel="Cancel request"
        destructive
        onConfirm={async () => {
          if (target) await cancel({ requestId: target.id });
        }}
        onClose={() => setTarget(null)}
      />
    </>
  );
}
