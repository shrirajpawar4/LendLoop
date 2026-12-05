import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireToolOwner, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { deleteToolCascade, activeLoansForTool, isToolAvailable } from "./lib/toolOps";
import {
  categoryValidator,
  conditionValidator,
  todayUtc,
  validateToolFields,
} from "./lib/validation";

/** Public: only { _id, name, category, available }. No owner info. */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const tools = await ctx.db.query("tools").order("desc").collect();
    return await Promise.all(
      tools.map(async (t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
        available: await isToolAvailable(ctx, t._id, today),
      })),
    );
  },
});

/** Authenticated browse list. Owner shown as name + trusted flag only (no email). */
export const list = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    await requireUser(ctx);
    const today = todayUtc();
    const q = category
      ? ctx.db.query("tools").withIndex("by_category", (i) => i.eq("category", category))
      : ctx.db.query("tools");
    const tools = await q.order("desc").collect();
    return await Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          owner: { name: owner?.name ?? "Unknown", isTrustedLender: owner?.isTrustedLender ?? false },
          available: await isToolAvailable(ctx, t._id, today),
        };
      }),
    );
  },
});

export const get = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    const t = await ctx.db.get(toolId);
    if (!t) throw appError("NOT_FOUND", "Tool not found.");
    const owner = await ctx.db.get(t.ownerId);
    return {
      _id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      owner: {
        _id: t.ownerId,
        name: owner?.name ?? "Unknown",
        isTrustedLender: owner?.isTrustedLender ?? false,
      },
      isOwner: t.ownerId === user._id,
      available: await isToolAvailable(ctx, t._id),
    };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
    return await Promise.all(
      tools.map(async (t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        description: t.description,
        available: await isToolAvailable(ctx, t._id, today),
      })),
    );
  },
});

/** Booked (active, not yet ended) ranges as dates only. */
export const bookedRanges = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireUser(ctx);
    const today = todayUtc();
    const loans = await activeLoansForTool(ctx, toolId);
    return loans
      .filter((l) => l.endDate > today)
      .map((l) => ({ startDate: l.startDate, endDate: l.endDate }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const fields = validateToolFields({ name: args.name, description: args.description });
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: fields.name ?? args.name,
      category: args.category,
      condition: args.condition,
      description: fields.description ?? args.description,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(categoryValidator),
    condition: v.optional(conditionValidator),
    description: v.optional(v.string()),
  },
  handler: async (ctx, { toolId, ...rest }) => {
    await requireToolOwner(ctx, toolId, { allowAdmin: true });
    const fields = validateToolFields({ name: rest.name, description: rest.description });
    await ctx.db.patch(toolId, {
      ...fields,
      ...(rest.category !== undefined ? { category: rest.category } : {}),
      ...(rest.condition !== undefined ? { condition: rest.condition } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const { tool } = await requireToolOwner(ctx, toolId, { allowAdmin: true });
    await deleteToolCascade(ctx, tool);
  },
});
