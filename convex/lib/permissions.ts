import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { requireUser } from "./auth";
import { appError } from "./errors";

type Ctx = QueryCtx | MutationCtx;

/** Request exists and caller is its lender (or admin). Used for approve/decline. */
export async function requireRequestLender(
  ctx: Ctx,
  requestId: Id<"requests">,
): Promise<{ user: Doc<"users">; request: Doc<"requests"> }> {
  const user = await requireUser(ctx);
  const request = await ctx.db.get(requestId);
  if (!request) throw appError("NOT_FOUND", "Request not found.");
  if (request.lenderId !== user._id && user.role !== "admin") {
    throw appError("FORBIDDEN", "Only the lender can decide on this request.");
  }
  return { user, request };
}

/** Request exists and caller is the borrower. */
export async function requireRequestBorrower(
  ctx: Ctx,
  requestId: Id<"requests">,
): Promise<{ user: Doc<"users">; request: Doc<"requests"> }> {
  const user = await requireUser(ctx);
  const request = await ctx.db.get(requestId);
  if (!request) throw appError("NOT_FOUND", "Request not found.");
  if (request.borrowerId !== user._id) {
    throw appError("FORBIDDEN", "Only the borrower can cancel this request.");
  }
  return { user, request };
}

/** Loan exists and caller is its lender (or admin). Used for markReturned. */
export async function requireLoanLender(
  ctx: Ctx,
  loanId: Id<"loans">,
): Promise<{ user: Doc<"users">; loan: Doc<"loans"> }> {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  if (!loan) throw appError("NOT_FOUND", "Loan not found.");
  if (loan.lenderId !== user._id && user.role !== "admin") {
    throw appError("FORBIDDEN", "Only the lender can mark this loan as returned.");
  }
  return { user, loan };
}
