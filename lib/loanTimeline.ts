// Display-only timeline for a loan: Requested -> Approved -> Pick up -> Return by -> Returned.
// All facts (dates, status, displayState) come from Convex; this just lays them out.

import { formatDate, formatTimestamp } from "./dates";

export type StepState = "done" | "current" | "todo" | "alert";
export type TimelineStep = { key: string; label: string; when: string | null; state: StepState };

export type TimelineLoan = {
  startDate: string;
  endDate: string;
  displayState: "upcoming" | "in_progress" | "overdue" | "returned";
  createdAt: number;
  requestedAt: number | null;
  returnedAt?: number;
};

export function buildTimeline(loan: TimelineLoan, today: string): TimelineStep[] {
  const returned = loan.displayState === "returned";
  const overdue = loan.displayState === "overdue";
  const started = today >= loan.startDate;
  const steps: TimelineStep[] = [
    {
      key: "requested",
      label: "Requested",
      when: loan.requestedAt !== null ? formatTimestamp(loan.requestedAt) : null,
      state: "done",
    },
    { key: "approved", label: "Approved", when: formatTimestamp(loan.createdAt), state: "done" },
    { key: "pickup", label: "Pick up", when: formatDate(loan.startDate), state: started || returned ? "done" : "todo" },
    {
      key: "return",
      label: "Return by",
      when: formatDate(loan.endDate),
      state: returned ? "done" : overdue ? "alert" : "todo",
    },
    {
      key: "returned",
      label: "Returned",
      when: loan.returnedAt !== undefined ? formatTimestamp(loan.returnedAt) : null,
      state: returned ? "done" : "todo",
    },
  ];
  // The first step that isn't done is "current" (an overdue return keeps its alert state).
  const next = steps.find((s) => s.state !== "done");
  if (next && next.state === "todo") next.state = "current";
  return steps;
}

/** One plain sentence for the big status banner. */
export function statusSummary(state: TimelineLoan["displayState"], loan: { startDate: string; endDate: string }): string {
  switch (state) {
    case "upcoming":
      return `Pick up ${formatDate(loan.startDate)}`;
    case "in_progress":
      return `Out on loan, due back ${formatDate(loan.endDate)}`;
    case "overdue":
      return `Was due back ${formatDate(loan.endDate)}`;
    case "returned":
      return "Returned. All done";
  }
}
