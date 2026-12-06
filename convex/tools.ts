import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireToolOwner, requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { partyView } from "./lib/parties";
import {
  activeLoansForTool,
  assertAttachablePhoto,
  deleteToolCascade,
  isToolAvailable,
  photoUrlFor,
} from "./lib/toolOps";
import {
  categoryValidator,
  conditionValidator,
  loanDisplayState,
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
        photoUrl: await photoUrlFor(ctx, t),
      })),
    );
  },
});

/** Returns a one-time upload URL for a tool photo. Any signed-in member. */
export const generatePhotoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Authenticated browse list. Owner shown as name + trusted flag only (no email). */
export const list = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    const user = await requireUser(ctx);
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
          owner: partyView(owner, user._id),
          isMine: t.ownerId === user._id,
          available: await isToolAvailable(ctx, t._id, today),
          photoUrl: await photoUrlFor(ctx, t),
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
      photoUrl: await photoUrlFor(ctx, t),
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
        photoUrl: await photoUrlFor(ctx, t),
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

/**
 * Owner view of one tool: pending requests and active/upcoming loans. Tool owner or admin only.
 * Minimal fields: borrower by name + trusted flag (never an email), dates, the request message and ids
 * the UI links to.
 */
export const ownerActivity = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const { user } = await requireToolOwner(ctx, toolId, { allowAdmin: true });
    const today = todayUtc();
    const [pending, active] = await Promise.all([
      ctx.db
        .query("requests")
        .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
        .collect(),
      activeLoansForTool(ctx, toolId),
    ]);
    const pendingViews = await Promise.all(
      pending
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map(async (r) => ({
          _id: r._id,
          borrower: partyView(await ctx.db.get(r.borrowerId), user._id),
          startDate: r.startDate,
          endDate: r.endDate,
          message: r.message ?? null,
        })),
    );
    const loanViews = await Promise.all(
      active
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map(async (l) => ({
          _id: l._id,
          borrower: partyView(await ctx.db.get(l.borrowerId), user._id),
          startDate: l.startDate,
          endDate: l.endDate,
          displayState: loanDisplayState(l, today),
        })),
    );
    return { pending: pendingViews, loans: loanViews };
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    photoId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const fields = validateToolFields({ name: args.name, description: args.description });
    if (args.photoId) await assertAttachablePhoto(ctx, args.photoId);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: fields.name ?? args.name,
      category: args.category,
      condition: args.condition,
      description: fields.description ?? args.description,
      ...(args.photoId ? { photoId: args.photoId } : {}),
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
    photoId: v.optional(v.id("_storage")),
    removePhoto: v.optional(v.boolean()),
  },
  handler: async (ctx, { toolId, ...rest }) => {
    const { tool } = await requireToolOwner(ctx, toolId, { allowAdmin: true });
    const fields = validateToolFields({ name: rest.name, description: rest.description });
    if (rest.photoId && rest.removePhoto) {
      throw appError("VALIDATION", "Cannot set and remove a photo at the same time.");
    }
    let photoPatch: { photoId: Id<"_storage"> | undefined } | Record<string, never> = {};
    if (rest.photoId) {
      if (rest.photoId !== tool.photoId) {
        await assertAttachablePhoto(ctx, rest.photoId, toolId);
        if (tool.photoId) await ctx.storage.delete(tool.photoId);
        photoPatch = { photoId: rest.photoId };
      }
    } else if (rest.removePhoto && tool.photoId) {
      await ctx.storage.delete(tool.photoId);
      photoPatch = { photoId: undefined };
    }
    await ctx.db.patch(toolId, {
      ...fields,
      ...photoPatch,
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
