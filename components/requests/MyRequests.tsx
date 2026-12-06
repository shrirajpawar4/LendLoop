"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CalendarClock, ClipboardList, History, Hourglass } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill, TrustedBadge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { Tabs, tabPanelProps } from "@/components/ui/Tabs";
import { ToolThumb } from "@/components/tools/ToolThumb";
import { formatRange } from "@/lib/dates";
import { requestGroup, requestPill, type RequestGroup } from "@/lib/requestGroups";
import { NotificationNote } from "./NotificationNote";

type Req = FunctionReturnType<typeof api.requests.listMine>[number];

const EMPTY: Record<RequestGroup, { title: string; description: string; icon: React.ReactNode }> = {
  waiting: {
    title: "Nothing waiting",
    description: "Requests you've sent that a neighbor hasn't answered yet show up here.",
    icon: <Hourglass className="h-5 w-5" strokeWidth={1.8} />,
  },
  active: {
    title: "No upcoming or active loans",
    description: "Once a neighbor approves a request, the loan appears here until you return the tool.",
    icon: <CalendarClock className="h-5 w-5" strokeWidth={1.8} />,
  },
  past: {
    title: "No past requests",
    description: "Returned, declined and cancelled requests are kept here.",
    icon: <History className="h-5 w-5" strokeWidth={1.8} />,
  },
};

function RequestCard({ r, loanState, onCancel }: { r: Req; loanState: Parameters<typeof requestPill>[1]; onCancel: () => void }) {
  const href = r.loanId ? `/loans/${r.loanId}` : r.toolDeleted ? null : `/tools/${r.toolId}`;
  return (
    <Card className="relative flex gap-3 p-3 transition-shadow focus-within:shadow-md hover:shadow-md sm:gap-4 sm:p-4">
      <ToolThumb photoUrl={r.toolPhotoUrl} name={r.toolName} category={r.toolCategory} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-sans text-body font-semibold leading-snug">
            {href ? (
              <Link
                href={href}
                className="line-clamp-2 after:absolute after:inset-0 after:content-[''] hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {r.toolName}
              </Link>
            ) : (
              <span className="text-muted">Deleted tool</span>
            )}
          </h2>
          <StatusPill status={requestPill(r.status, loanState)} />
        </div>
        <p className="text-small font-medium">{formatRange(r.startDate, r.endDate)}</p>
        <p className="flex items-center gap-1.5 text-small text-muted">
          <span className="truncate">from {r.lender.name}</span>
          {r.lender.isTrustedLender && <TrustedBadge compact />}
        </p>
        {r.message && <p className="line-clamp-2 text-small text-muted">&ldquo;{r.message}&rdquo;</p>}
        <NotificationNote status={r.notification} />
        {r.status === "pending" && (
          <div className="relative z-10 pt-1">
            <Button variant="secondary" size="sm" onClick={onCancel}>
              Cancel request
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

export function MyRequests() {
  const requests = useQuery(api.requests.listMine);
  const loans = useQuery(api.loans.listMine);
  const cancel = useMutation(api.requests.cancel);
  const [target, setTarget] = useState<{ id: Id<"requests">; toolName: string } | null>(null);
  const [picked, setPicked] = useState<RequestGroup | null>(null);

  const loading = requests === undefined || loans === undefined;
  const stateByLoan = new Map(loans?.asBorrower.map((l) => [l._id, l.displayState]));
  const rows = (requests ?? []).map((r) => {
    const loanState = r.loanId ? stateByLoan.get(r.loanId) : undefined;
    return { r, loanState, group: requestGroup(r.status, loanState) };
  });
  const counts: Record<RequestGroup, number> = {
    waiting: rows.filter((x) => x.group === "waiting").length,
    active: rows.filter((x) => x.group === "active").length,
    past: rows.filter((x) => x.group === "past").length,
  };
  const defaultTab: RequestGroup = counts.waiting > 0 ? "waiting" : counts.active > 0 ? "active" : counts.past > 0 ? "past" : "waiting";
  const tab = picked ?? defaultTab;
  const shown = rows.filter((x) => x.group === tab);

  return (
    <>
      <PageHeader title="My requests" description="Tools you've asked to borrow, and where each one stands." />
      {loading ? (
        <ListSkeleton />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" strokeWidth={1.8} />}
          title="No requests yet"
          description="Find something you need and ask your neighbor. You'll see each request here, from waiting to returned."
          action={
            <Link href="/dashboard" className={buttonClasses("primary", "lg")}>
              Browse tools
            </Link>
          }
        />
      ) : (
        <>
          <Tabs
            label="Request status"
            idPrefix="myreq"
            value={tab}
            onChange={setPicked}
            tabs={[
              { id: "waiting", label: "Waiting", count: counts.waiting },
              { id: "active", label: "Upcoming & active" },
              { id: "past", label: "Past" },
            ]}
          />
          <div {...tabPanelProps("myreq", tab)} className="outline-none">
            {shown.length === 0 ? (
              <EmptyState compact {...EMPTY[tab]} />
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {shown.map(({ r, loanState }) => (
                  <li key={r._id}>
                    <RequestCard r={r} loanState={loanState} onCancel={() => setTarget({ id: r._id, toolName: r.toolName })} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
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
