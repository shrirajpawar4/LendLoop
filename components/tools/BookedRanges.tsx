"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDate } from "@/lib/dates";

export function BookedRanges({ toolId }: { toolId: Id<"tools"> }) {
  const ranges = useQuery(api.tools.bookedRanges, { toolId });
  return (
    <section aria-labelledby="booked-heading">
      <h2 id="booked-heading" className="text-sm font-semibold">
        Already booked
      </h2>
      {ranges === undefined ? (
        <Skeleton className="mt-2 h-12 w-full" />
      ) : ranges.length === 0 ? (
        <p className="mt-1 text-sm text-muted">No bookings yet. Any dates are open.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-surface text-sm">
          {ranges.map((r) => (
            <li key={`${r.startDate}-${r.endDate}`} className="flex justify-between gap-3 px-3 py-2">
              <span>
                {formatDate(r.startDate)} to {formatDate(r.endDate)}
              </span>
              <span className="text-muted">return by {formatDate(r.endDate)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
