"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, Circle, CircleAlert, PackageCheck } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill, TrustedBadge } from "@/components/ui/Badge";
import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToolThumb } from "@/components/tools/ToolThumb";
import { daysBetween, formatDate, formatDays, todayYmd } from "@/lib/dates";
import { buildTimeline, statusSummary, type StepState } from "@/lib/loanTimeline";
import { ActivityPanel } from "./ActivityPanel";

const STATE_TEXT: Record<StepState, string> = {
  done: "done",
  current: "next",
  todo: "not yet",
  alert: "overdue",
};

function Party({ role, p }: { role: string; p: { name: string; isTrustedLender: boolean; isYou: boolean } }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <dt className="text-small text-muted">{role}</dt>
      <dd className="flex items-center gap-2 text-small font-medium">
        {p.isYou ? "You" : p.name}
        {p.isTrustedLender && <TrustedBadge />}
      </dd>
    </div>
  );
}

export function LoanDetail() {
  const { id } = useParams<{ id: string }>();
  const loan = useQuery(api.loans.get, { loanId: id as Id<"loans"> });
  const markReturned = useMutation(api.loans.markReturned);
  const [confirming, setConfirming] = useState(false);
  const [today] = useState(todayYmd);

  if (loan === undefined) {
    return (
      <div role="status" aria-label="Loading loan" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const steps = buildTimeline(loan, today);
  const backHref = loan.viewerIsBorrower ? "/my-requests" : loan.lender.isYou ? "/incoming-requests" : "/admin";
  const backLabel = loan.viewerIsBorrower ? "My requests" : loan.lender.isYou ? "Incoming" : "Admin";
  const canReturn = loan.status === "active" && loan.viewerIsLender;

  return (
    <div>
      <BackLink href={backHref}>{backLabel}</BackLink>
      <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div className="min-w-0 space-y-6">
          <Card className="flex gap-4 p-4 sm:p-5">
            <ToolThumb photoUrl={loan.toolPhotoUrl} name={loan.toolName} category={loan.toolCategory} size="lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-h2 lg:text-h1">
                {loan.toolDeleted ? (
                  "Deleted tool"
                ) : (
                  <Link href={`/tools/${loan.toolId}`} className="hover:text-accent-ink">
                    {loan.toolName}
                  </Link>
                )}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusPill status={loan.displayState} />
                <span className="text-small font-medium">{statusSummary(loan.displayState, loan)}</span>
              </div>
            </div>
          </Card>

          {canReturn && (
            <Button size="lg" className="w-full lg:hidden" onClick={() => setConfirming(true)}>
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
              Mark returned
            </Button>
          )}

          <section aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="mb-3 text-h3">
              Timeline
            </h2>
            <Card>
              <ol className="relative space-y-5">
                {steps.map((s, i) => (
                  <li key={s.key} aria-current={s.state === "current" || s.state === "alert" ? "step" : undefined} className="relative flex gap-4">
                    {i < steps.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[0.8125rem] top-7 h-[calc(100%-0.25rem)] w-0.5 ${s.state === "done" ? "bg-accent/50" : "bg-line-strong"}`}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        s.state === "done"
                          ? "bg-accent text-accent-fg"
                          : s.state === "alert"
                            ? "bg-danger text-accent-fg"
                            : s.state === "current"
                              ? "bg-panel text-accent-ink ring-2 ring-accent"
                              : "bg-panel text-line-strong ring-2 ring-line-strong"
                      }`}
                    >
                      {s.state === "done" ? (
                        <Check className="h-4 w-4" strokeWidth={3} />
                      ) : s.state === "alert" ? (
                        <CircleAlert className="h-4 w-4" />
                      ) : (
                        <Circle className="h-2.5 w-2.5 fill-current" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className={`text-small font-semibold ${s.state === "todo" ? "text-muted" : ""} ${s.state === "alert" ? "text-danger-ink" : ""}`}>
                        {s.label}
                        <span className="sr-only"> ({STATE_TEXT[s.state]})</span>
                        {s.state === "alert" && " – overdue"}
                      </p>
                      <p className="text-small text-muted">{s.when ?? (s.state === "done" ? "" : "Pending")}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </section>

          <ActivityPanel loanId={loan._id} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {canReturn && (
            <Button size="lg" className="w-full max-lg:hidden" onClick={() => setConfirming(true)}>
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
              Mark returned
            </Button>
          )}
          <Card className="py-2">
            <dl className="divide-y divide-line">
              <Party role="Lender" p={loan.lender} />
              <Party role="Borrower" p={loan.borrower} />
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-small text-muted">Pick up</dt>
                <dd className="text-small font-medium">{formatDate(loan.startDate)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-small text-muted">Return by</dt>
                <dd className="text-small font-medium">{formatDate(loan.endDate)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-small text-muted">Length</dt>
                <dd className="text-small font-medium">{formatDays(daysBetween(loan.startDate, loan.endDate))}</dd>
              </div>
            </dl>
          </Card>
        </aside>
      </div>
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
