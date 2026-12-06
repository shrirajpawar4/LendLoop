"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill, TrustedBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ActivityPanel } from "./ActivityPanel";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDate, formatTimestamp } from "@/lib/dates";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 py-3 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="flex items-center gap-2 font-medium">{children}</dd>
    </div>
  );
}

export function LoanDetail() {
  const { id } = useParams<{ id: string }>();
  const loan = useQuery(api.loans.get, { loanId: id as Id<"loans"> });
  const markReturned = useMutation(api.loans.markReturned);
  const [confirming, setConfirming] = useState(false);

  if (loan === undefined) return <Skeleton className="h-72 max-w-xl" />;

  return (
    <div className="max-w-xl">
      <Link href="/my-requests" className="text-sm text-muted hover:text-ink">
        &larr; Back
      </Link>
      <div className="mb-6 mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {loan.toolDeleted ? (
            "Deleted tool"
          ) : (
            <Link href={`/tools/${loan.toolId}`} className="hover:text-accent-ink">
              {loan.toolName}
            </Link>
          )}
        </h1>
        <StatusPill status={loan.displayState} />
      </div>
      <Card className="py-2">
        <dl className="divide-y divide-line">
          <Row label="Lender">
            {loan.lender.name}
            {loan.lender.isTrustedLender && <TrustedBadge />}
          </Row>
          <Row label="Borrower">{loan.borrower.name}</Row>
          <Row label="Pick up">{formatDate(loan.startDate)}</Row>
          <Row label="Return by">{formatDate(loan.endDate)}</Row>
          {loan.returnedAt !== undefined && <Row label="Returned on">{formatTimestamp(loan.returnedAt)}</Row>}
        </dl>
      </Card>
      {loan.status === "active" && loan.viewerIsLender && (
        <div className="mt-4">
          <Button onClick={() => setConfirming(true)}>Mark returned</Button>
        </div>
      )}
      <ActivityPanel loanId={loan._id} />
      <ConfirmDialog
        open={confirming}
        title="Mark as returned?"
        description={`Confirm you have ${loan.toolName} back in hand from ${loan.borrower.name}. This can't be undone.`}
        confirmLabel="Mark returned"
        onConfirm={() => markReturned({ loanId: loan._id })}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
