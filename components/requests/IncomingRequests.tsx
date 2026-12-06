"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Inbox, PackageCheck, X } from "lucide-react";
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
import { Tabs, tabPanelProps } from "@/components/ui/Tabs";
import { ToolThumb } from "@/components/tools/ToolThumb";
import { daysBetween, formatDate, formatDays, formatRange } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { NotificationNote } from "./NotificationNote";

type Incoming = FunctionReturnType<typeof api.requests.listIncoming>[number];
type Tab = "answer" | "loan";

const stretch =
  "after:absolute after:inset-0 after:content-[''] hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function PendingRow({ r, onDecline }: { r: Incoming; onDecline: () => void }) {
  const approve = useMutation(api.requests.approve);
  const { busy, error, run } = useAction();
  const who = r.borrower.name;
  return (
    <Card className="relative space-y-4 p-3 transition-shadow focus-within:shadow-md hover:shadow-md sm:p-4">
      <div className="flex gap-3 sm:gap-4">
        <ToolThumb photoUrl={r.toolPhotoUrl} name={r.toolName} category={r.toolCategory} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-sans text-body font-semibold leading-snug">
              <Link href={`/tools/${r.toolId}`} className={`line-clamp-2 ${stretch}`}>
                {r.toolName}
              </Link>
            </h2>
            <StatusPill status="pending" />
          </div>
          <p className="text-small text-muted">
            <span className="font-medium text-ink">{who}</span> asks to borrow it
          </p>
          <p className="text-small font-medium">
            {formatRange(r.startDate, r.endDate)}
            <span className="font-normal text-muted"> · {formatDays(daysBetween(r.startDate, r.endDate))}</span>
          </p>
          {r.message && <p className="line-clamp-3 text-small text-muted">&ldquo;{r.message}&rdquo;</p>}
          <NotificationNote status={r.notification} />
        </div>
      </div>
      <div className="relative z-10 space-y-3 border-t border-line pt-3">
        <InlineError message={error} />
        <p className="text-[0.8125rem] text-muted">
          Approving creates the loan and emails {who}. Declining lets {who} know too.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button loading={busy} className="sm:min-w-32" onClick={() => void run(() => approve({ requestId: r._id }))}>
            <Check className="h-4 w-4" aria-hidden="true" />
            Approve
          </Button>
          <Button variant="secondary" disabled={busy} className="sm:min-w-32" onClick={onDecline}>
            <X className="h-4 w-4" aria-hidden="true" />
            Decline
          </Button>
        </div>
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
  const [picked, setPicked] = useState<Tab | null>(null);

  const loading = incoming === undefined || loans === undefined;
  const activeLoans = loans?.asLender.filter((l) => l.status === "active") ?? [];
  // Open on the tab that needs attention.
  const tab: Tab = picked ?? (incoming && incoming.length === 0 && activeLoans.length > 0 ? "loan" : "answer");

  return (
    <>
      <PageHeader title="Incoming" description="Neighbors asking to borrow your tools, and what's currently out on loan." />
      {loading ? (
        <ListSkeleton />
      ) : (
        <>
          <Tabs
            label="Incoming"
            idPrefix="incoming"
            value={tab}
            onChange={setPicked}
            tabs={[
              { id: "answer", label: "Needs your answer", count: incoming.length },
              { id: "loan", label: "Out on loan", count: activeLoans.length },
            ]}
          />
          <div {...tabPanelProps("incoming", tab)} className="outline-none">
            {tab === "answer" ? (
              incoming.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="h-5 w-5" strokeWidth={1.8} />}
                  title="No requests to answer"
                  description="When a neighbor asks to borrow one of your tools, it shows up here and you get an email."
                  action={
                    <Link href="/my-listings" className={buttonClasses("secondary", "lg")}>
                      See my tools
                    </Link>
                  }
                />
              ) : (
                <ul className="grid gap-3 lg:grid-cols-2">
                  {incoming.map((r) => (
                    <li key={r._id}>
                      <PendingRow
                        r={r}
                        onDecline={() => setDeclineTarget({ id: r._id, label: `${r.borrower.name}'s request for ${r.toolName}` })}
                      />
                    </li>
                  ))}
                </ul>
              )
            ) : activeLoans.length === 0 ? (
              <EmptyState
                icon={<PackageCheck className="h-5 w-5" strokeWidth={1.8} />}
                title="Nothing out on loan"
                description="Approved loans appear here until you mark the tool as returned."
                action={
                  <Link href="/tools/new" className={buttonClasses("primary", "lg")}>
                    List a tool
                  </Link>
                }
              />
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {activeLoans.map((l) => (
                  <li key={l._id}>
                    <Card className="relative space-y-3 p-3 transition-shadow focus-within:shadow-md hover:shadow-md sm:p-4">
                      <div className="flex gap-3 sm:gap-4">
                        <ToolThumb photoUrl={l.toolPhotoUrl} name={l.toolName} category={l.toolCategory} />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="font-sans text-body font-semibold leading-snug">
                              <Link href={`/loans/${l._id}`} className={`line-clamp-2 ${stretch}`}>
                                {l.toolName}
                              </Link>
                            </h2>
                            <StatusPill status={l.displayState} />
                          </div>
                          <p className="text-small text-muted">
                            With <span className="font-medium text-ink">{l.borrower.name}</span>
                          </p>
                          <p className="text-small font-medium">
                            {formatRange(l.startDate, l.endDate)}
                          </p>
                          <p className="text-small text-muted">Due back {formatDate(l.endDate)}</p>
                        </div>
                      </div>
                      <div className="relative z-10 border-t border-line pt-3">
                        <Button
                          variant="secondary"
                          onClick={() => setReturnTarget({ id: l._id, label: `${l.toolName} from ${l.borrower.name}` })}
                        >
                          <PackageCheck className="h-4 w-4" aria-hidden="true" />
                          Mark returned
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      <ConfirmDialog
        open={declineTarget !== null}
        title="Decline this request?"
        description={`${declineTarget?.label ?? "This request"} will be declined and the borrower will be emailed. This can't be undone.`}
        confirmLabel="Decline request"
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
