"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { Mail } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { activityLabel, relativeTime } from "@/lib/activity";

/** Recent emails and reminders for a loan. Participants and admins only. */
export function ActivityPanel({ loanId }: { loanId: Id<"loans"> }) {
  const items = useQuery(api.loans.activity, { loanId });
  const [now] = useState(() => Date.now());

  return (
    <section aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="text-h3">
        Notifications &amp; reminders
      </h2>
      <p className="mb-3 mt-1 text-small text-muted">
        The emails LendLoop sends about this loan: request updates, and a reminder if the return is late.
      </p>
      {items === undefined ? (
        <Skeleton className="h-16" />
      ) : items.length === 0 ? (
        <Card className="flex items-center gap-3">
          <Mail className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
          <p className="text-small text-muted">Nothing sent yet. Emails and reminders will appear here.</p>
        </Card>
      ) : (
        <Card className="py-2">
          <ul className="divide-y divide-line">
            {items.map((item, i) => (
              <li key={`${item.kind}-${item.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-small">
                <span className={item.status === "failed" ? "font-medium text-danger-ink" : "font-medium"}>
                  {activityLabel(item.kind, item.status)}
                </span>
                <span className="text-muted">
                  {relativeTime(item.at, now)}
                  {item.attempts !== null && item.attempts > 1 && ` · ${item.attempts} attempts`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
