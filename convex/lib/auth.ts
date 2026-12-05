import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { appError } from "./errors";

type Ctx = QueryCtx | MutationCtx;

/** Identity comes only from the verified Clerk JWT, never from args. */
export async function requireIdentity(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw appError("UNAUTHENTICATED", "You must be signed in.");
  return identity;
}

export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  await requireIdentity(ctx);
  const user = await getCurrentUser(ctx);
  if (!user) throw appError("UNAUTHENTICATED", "User profile not found. Please sign in again.");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw appError("FORBIDDEN", "Admin access required.");
  return user;
}

export async function requireToolOwner(
  ctx: Ctx,
  toolId: Id<"tools">,
  opts: { allowAdmin?: boolean } = {},
): Promise<{ user: Doc<"users">; tool: Doc<"tools"> }> {
  const user = await requireUser(ctx);
  const tool = await ctx.db.get(toolId);
  if (!tool) throw appError("NOT_FOUND", "Tool not found.");
  const isOwner = tool.ownerId === user._id;
  const isAdmin = opts.allowAdmin === true && user.role === "admin";
  if (!isOwner && !isAdmin) throw appError("FORBIDDEN", "You do not own this tool.");
  return { user, tool };
}

export async function requireLoanParticipant(
  ctx: Ctx,
  loanId: Id<"loans">,
): Promise<{ user: Doc<"users">; loan: Doc<"loans"> }> {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  if (!loan) throw appError("NOT_FOUND", "Loan not found.");
  const ok =
    loan.borrowerId === user._id || loan.lenderId === user._id || user.role === "admin";
  if (!ok) throw appError("FORBIDDEN", "You are not a participant in this loan.");
  return { user, loan };
}
