import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { appError } from "./lib/errors";
import { deleteToolCascade, photoUrlFor } from "./lib/toolOps";
import { loanView } from "./loans";
import { todayUtc } from "./lib/validation";

export const listAllTools = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").order("desc").collect();
    return await Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          owner: { _id: t.ownerId, name: owner?.name ?? "Unknown", email: owner?.email ?? null },
          createdAt: t.createdAt,
          photoUrl: await photoUrlFor(ctx, t),
        };
      }),
    );
  },
});

export const removeTool = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw appError("NOT_FOUND", "Tool not found.");
    await deleteToolCascade(ctx, tool);
  },
});

export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await Promise.all(loans.map((l) => loanView(ctx, l, today)));
  },
});

export const searchUsers = query({
  args: { query: v.string() },
  handler: async (ctx, { query: text }) => {
    await requireAdmin(ctx);
    const term = text.trim();
    const users =
      term.length === 0
        ? await ctx.db.query("users").take(25)
        : await ctx.db
            .query("users")
            .withSearchIndex("search_name", (q) => q.search("name", term))
            .take(25);
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      isTrustedLender: u.isTrustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), isTrusted: v.boolean() },
  handler: async (ctx, { userId, isTrusted }) => {
    await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) throw appError("NOT_FOUND", "User not found.");
    await ctx.db.patch(userId, { isTrustedLender: isTrusted });
  },
});
