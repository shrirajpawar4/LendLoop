import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireLoanParticipant, requireUser } from "./lib/auth";
import { notificationStatus } from "./lib/activity";
import { appError } from "./lib/errors";
import { partyView } from "./lib/parties";
import { photoUrlFor } from "./lib/toolOps";
import { requireLoanLender } from "./lib/permissions";
import { loanDisplayState, todayUtc } from "./lib/validation";

/** Shapes a loan for clients. No emails; tolerates a deleted tool. */
export async function loanView(ctx: QueryCtx, loan: Doc<"loans">, today: string, viewerId: Id<"users">) {
  const tool = await ctx.db.get(loan.toolId);
  const borrower = await ctx.db.get(loan.borrowerId);
  const lender = await ctx.db.get(loan.lenderId);
  return {
    _id: loan._id,
    requestId: loan.requestId,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Deleted tool",
    toolDeleted: tool === null,
    toolPhotoUrl: tool ? await photoUrlFor(ctx, tool) : null,
    toolCategory: tool?.category ?? null,
    borrower: partyView(borrower, viewerId),
    lender: partyView(lender, viewerId),
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    displayState: loanDisplayState(loan, today),
    returnedAt: loan.returnedAt,
    createdAt: loan.createdAt,
  };
}

export const get = query({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const { user, loan } = await requireLoanParticipant(ctx, loanId);
    const request = await ctx.db.get(loan.requestId);
    return {
      ...(await loanView(ctx, loan, todayUtc(), user._id)),
      // When the borrower asked (for the timeline); approval time is the loan's createdAt.
      requestedAt: request?.createdAt ?? null,
      // UI hints only; markReturned enforces the same rule server-side.
      viewerIsLender: loan.lenderId === user._id || user.role === "admin",
      viewerIsBorrower: loan.borrowerId === user._id,
    };
  },
});

const MAX_ACTIVITY = 20;

/**
 * Recent automation activity for a loan: notification events for its request plus reminder logs.
 * Minimal fields only (no payloads, no emails). Participants and admins only.
 */
export const activity = query({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const { loan } = await requireLoanParticipant(ctx, loanId);
    const [events, logs] = await Promise.all([
      ctx.db
        .query("automationEvents")
        .withIndex("by_subject", (q) => q.eq("subjectType", "request").eq("subjectId", loan.requestId as string))
        .take(MAX_ACTIVITY),
      ctx.db.query("reminderLogs").withIndex("by_loan", (q) => q.eq("loanId", loan._id)).take(MAX_ACTIVITY),
    ]);
    const items = [
      ...events.map((e) => ({
        kind: e.type,
        status: notificationStatus(e),
        at: e.notifiedAt ?? e.deliveredAt ?? e.createdAt,
        attempts: e.attempts as number | null,
      })),
      ...logs.map((l) => ({
        kind: "reminder.overdue" as const,
        status: (l.status === "sent" ? "sent" : l.status === "failed" ? "failed" : "sending") as
          | "sent"
          | "sending"
          | "failed",
        at: l.sentAt ?? l.claimedAt,
        attempts: null as number | null,
      })),
    ];
    return items.sort((a, b) => b.at - a.at).slice(0, MAX_ACTIVITY);
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = todayUtc();
    const [borrowed, lent] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
        .order("desc")
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
        .order("desc")
        .collect(),
    ]);
    return {
      asBorrower: await Promise.all(borrowed.map((l) => loanView(ctx, l, today, user._id))),
      asLender: await Promise.all(lent.map((l) => loanView(ctx, l, today, user._id))),
    };
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const { loan } = await requireLoanLender(ctx, loanId);
    if (loan.status !== "active") {
      throw appError("CONFLICT", "This loan has already been returned.");
    }
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
  },
});
