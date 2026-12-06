"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { activityLabel, relativeTime } from "@/lib/activity";

/** Recent automation activity (notifications and reminders) for a loan. Participants and admins only. */
export function ActivityPanel({ loanId }: { loanId: Id<"loans"> }) {
  const items = useQuery(api.loans.activity, { loanId });
  const [now] = useState(() => Date.now());

  return (
    <section aria-labelledby="activity-heading" className="mt-8">
      <h2 id="activity-heading" className="mb-3 text-lg font-semibold">
        Automation activity
      </h2>
      {items === undefined ? (
        <Skeleton className="h-16" />
      ) : items.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">No automation activity yet. Notifications and reminders will appear here.</p>
        </Card>
      ) : (
        <Card className="py-2">
          <ul className="divide-y divide-line">
            {items.map((item, i) => (
              <li key={`${item.kind}-${item.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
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
