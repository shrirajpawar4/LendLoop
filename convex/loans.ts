import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireLoanParticipant, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { requireLoanLender } from "./lib/permissions";
import { loanDisplayState, todayUtc } from "./lib/validation";

/** Shapes a loan for clients. No emails; tolerates a deleted tool. */
export async function loanView(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const tool = await ctx.db.get(loan.toolId);
  const borrower = await ctx.db.get(loan.borrowerId);
  const lender = await ctx.db.get(loan.lenderId);
  return {
    _id: loan._id,
    requestId: loan.requestId,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Deleted tool",
    toolDeleted: tool === null,
    borrower: { name: borrower?.name ?? "Unknown" },
    lender: { name: lender?.name ?? "Unknown", isTrustedLender: lender?.isTrustedLender ?? false },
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
    const { loan } = await requireLoanParticipant(ctx, loanId);
    return await loanView(ctx, loan, todayUtc());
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
      asBorrower: await Promise.all(borrowed.map((l) => loanView(ctx, l, today))),
      asLender: await Promise.all(lent.map((l) => loanView(ctx, l, today))),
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
