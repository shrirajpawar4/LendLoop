// Display grouping for "My requests". Labels and buckets only; the statuses themselves come from Convex.

import type { Status } from "./labels";

export type RequestGroup = "waiting" | "active" | "past";

type LoanState = "upcoming" | "in_progress" | "overdue" | "returned";

export function requestGroup(status: "pending" | "approved" | "declined" | "cancelled", loanState: LoanState | undefined): RequestGroup {
  if (status === "pending") return "waiting";
  if (status === "approved") return loanState === "returned" ? "past" : "active";
  return "past";
}

/** One pill per request: an approved request shows the loan's state (Upcoming, In progress, Overdue, Returned). */
export function requestPill(
  status: "pending" | "approved" | "declined" | "cancelled",
  loanState: LoanState | undefined,
): Status {
  return status === "approved" && loanState ? loanState : status;
}
