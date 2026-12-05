import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { appError } from "./errors";
import { isLoanCurrent, todayUtc } from "./validation";

type Ctx = QueryCtx | MutationCtx;

export async function activeLoansForTool(ctx: Ctx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "active"))
    .collect();
}

export async function isToolAvailable(ctx: Ctx, toolId: Id<"tools">, today = todayUtc()) {
  const loans = await activeLoansForTool(ctx, toolId);
  return !loans.some((l) => isLoanCurrent(l, today));
}

/**
 * Deletes a tool. Rejects (CONFLICT) if any active loan exists; cancels pending requests.
 * Caller must have already authorized.
 */
export async function deleteToolCascade(ctx: MutationCtx, tool: Doc<"tools">) {
  const active = await activeLoansForTool(ctx, tool._id);
  if (active.length > 0) {
    throw appError("CONFLICT", "This tool has active or upcoming loans and cannot be deleted.");
  }
  const pending = await ctx.db
    .query("requests")
    .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
    .collect();
  const now = Date.now();
  for (const r of pending) {
    await ctx.db.patch(r._id, { status: "cancelled", decidedAt: now });
  }
  await ctx.db.delete(tool._id);
}
