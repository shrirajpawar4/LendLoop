"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { ArrowRight } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { StatusPill } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatRange } from "@/lib/dates";

/** Owner-only: who is waiting on an answer and which loans are upcoming or out, for this one tool. */
export function OwnerPanel({ toolId }: { toolId: Id<"tools"> }) {
  const data = useQuery(api.tools.ownerActivity, { toolId });
  if (data === undefined) return <Skeleton className="h-24 w-full" />;

  return (
    <div className="space-y-5">
      <section aria-labelledby="owner-pending">
        <h3 id="owner-pending" className="font-sans text-small font-semibold">
          Waiting for your answer{data.pending.length > 0 ? ` (${data.pending.length})` : ""}
        </h3>
        {data.pending.length === 0 ? (
          <p className="mt-1 text-small text-muted">No one is waiting on this tool.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-surface">
            {data.pending.map((r) => (
              <li key={r._id}>
                <Link
                  href="/incoming-requests"
                  className="flex min-h-11 items-center justify-between gap-3 px-3 py-2.5 text-small hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.borrower.name}</span>
                    <span className="block text-muted">{formatRange(r.startDate, r.endDate)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-medium text-accent-ink">
                    Answer
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="owner-loans">
        <h3 id="owner-loans" className="font-sans text-small font-semibold">
          Upcoming and active loans
        </h3>
        {data.loans.length === 0 ? (
          <p className="mt-1 text-small text-muted">Nothing booked yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-surface">
            {data.loans.map((l) => (
              <li key={l._id}>
                <Link
                  href={`/loans/${l._id}`}
                  className="flex min-h-11 items-center justify-between gap-3 px-3 py-2.5 text-small hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{l.borrower.name}</span>
                    <span className="block text-muted">{formatRange(l.startDate, l.endDate)}</span>
                  </span>
                  <StatusPill status={l.displayState} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
