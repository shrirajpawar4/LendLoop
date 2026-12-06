import { v } from "convex/values";
import { internal } from "./_generated/api";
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
    const admin = await requireAdmin(ctx);
    const today = todayUtc();
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await Promise.all(loans.map((l) => loanView(ctx, l, today, admin._id)));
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

const LIST_LIMIT = 50;

/** Recent failed + pending outbox events (no payload / emails) and open n8n failures. */
export const listAutomation = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const failed = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) => q.eq("status", "failed"))
      .order("desc")
      .take(LIST_LIMIT);
    const pending = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) => q.eq("status", "pending"))
      .order("desc")
      .take(LIST_LIMIT);
    const events = [...failed, ...pending]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((e) => ({
        eventId: e.eventId,
        type: e.type,
        status: e.status,
        attempts: e.attempts,
        lastError: e.lastError ?? null,
        subject: { type: e.subjectType, id: e.subjectId },
        createdAt: e.createdAt,
      }));
    const open = await ctx.db
      .query("automationFailures")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .order("desc")
      .take(LIST_LIMIT);
    const failures = open.map((f) => ({
      _id: f._id,
      executionId: f.executionId,
      workflowName: f.workflowName,
      failedAt: f.failedAt,
      errorSummary: f.errorSummary,
      lastNodeExecuted: f.lastNodeExecuted ?? null,
      eventId: f.eventId ?? null,
      createdAt: f.createdAt,
    }));
    return { events, failures };
  },
});

/** Failed -> pending, attempts reset, delivery rescheduled. Safe: n8n claims by eventId. */
export const replayEvent = mutation({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) throw appError("NOT_FOUND", "Event not found.");
    if (event.status !== "failed") throw appError("CONFLICT", "Only failed events can be replayed.");
    await ctx.db.patch(event._id, {
      status: "pending",
      attempts: 0,
      nextAttemptAt: Date.now(),
      lastError: undefined,
      processedAt: undefined, // lets n8n claim it again
    });
    const linked = await ctx.db
      .query("automationFailures")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .collect();
    for (const f of linked) {
      if (f.status === "open") await ctx.db.patch(f._id, { status: "replayed" });
    }
    await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId });
  },
});

export const dismissFailure = mutation({
  args: { failureId: v.id("automationFailures") },
  handler: async (ctx, { failureId }) => {
    await requireAdmin(ctx);
    const failure = await ctx.db.get(failureId);
    if (!failure) throw appError("NOT_FOUND", "Failure not found.");
    await ctx.db.patch(failureId, { status: "dismissed" });
  },
});
