/**
 * Dev/test helpers for scripts/smoke-n8n.ts. ALL INTERNAL: not callable from clients, only from the
 * Convex dashboard/CLI (`npx convex run devSeed:<name>`) or other server code. Never weaken admin checks;
 * `replayFailedEvents` is the CLI-only equivalent of admin.replayEvent.
 */
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { enqueueEvent } from "./lib/outbox";

async function seedParties(ctx: MutationCtx, tag: string) {
  const now = Date.now();
  const lenderId = await ctx.db.insert("users", {
    clerkId: `seed_lender_${tag}`, email: `lender-${tag}@seed.lendloop.test`, emailVerified: true,
    name: `Léa Lender ${tag}`, role: "user", isTrustedLender: true, createdAt: now,
  });
  const borrowerId = await ctx.db.insert("users", {
    clerkId: `seed_borrower_${tag}`, email: `borrower-${tag}@seed.lendloop.test`, emailVerified: true,
    name: `Zoë "Bo" Borrower ${tag}`, role: "user", isTrustedLender: false, createdAt: now,
  });
  const toolId = await ctx.db.insert("tools", {
    ownerId: lenderId, name: `Smoke drill ${tag}`, category: "power_tools", condition: "good",
    description: "Seeded by devSeed for the n8n smoke test.", createdAt: now, updatedAt: now,
  });
  return { lenderId, borrowerId, toolId, now };
}

/** Pending request + `request.created` outbox event that is NOT scheduled for delivery. */
export const createPendingEvent = internalMutation({
  args: { tag: v.string(), deliver: v.optional(v.boolean()) },
  handler: async (ctx, { tag, deliver }) => {
    const { lenderId, borrowerId, toolId, now } = await seedParties(ctx, tag);
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId, lenderId, startDate: "2030-01-10", endDate: "2030-01-12", status: "pending", createdAt: now,
    });
    const request = (await ctx.db.get(requestId))!;
    const lender = (await ctx.db.get(lenderId))!;
    const eventId = await enqueueEvent(ctx, { type: "request.created", request, recipient: lender, toolName: `Smoke drill ${tag}` });
    if (!deliver) {
      // enqueueEvent already scheduled `deliver`, which skips events that are not yet due. Park the
      // event a day out so only the smoke script (acting as Convex) sends it to n8n.
      const ev = await ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique();
      if (ev) await ctx.db.patch(ev._id, { nextAttemptAt: now + 24 * 3600 * 1000 });
    }
    return { eventId, recipientEmail: lender.email };
  },
});

/** Active loan that is overdue (ended 2000-01-01), plus its borrower email. */
export const createOverdueLoan = internalMutation({
  args: { tag: v.string() },
  handler: async (ctx, { tag }) => {
    const { lenderId, borrowerId, toolId, now } = await seedParties(ctx, tag);
    const requestId = await ctx.db.insert("requests", {
      toolId, borrowerId, lenderId, startDate: "1999-12-28", endDate: "2000-01-01", status: "approved", createdAt: now,
    });
    const loanId = await ctx.db.insert("loans", {
      requestId, toolId, borrowerId, lenderId, startDate: "1999-12-28", endDate: "2000-01-01", status: "active", createdAt: now,
    });
    const borrower = (await ctx.db.get(borrowerId))!;
    return { loanId: loanId as string, borrowerEmail: borrower.email };
  },
});

export const returnLoan = internalMutation({
  args: { loanId: v.string() },
  handler: async (ctx, { loanId }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    if (id) await ctx.db.patch(id, { status: "returned", returnedAt: Date.now() });
  },
});

/** Read-only snapshot of the rows a smoke check cares about. */
export const inspect = internalQuery({
  args: { eventId: v.optional(v.string()), loanId: v.optional(v.string()) },
  handler: async (ctx, { eventId, loanId }) => {
    const event = eventId
      ? await ctx.db.query("automationEvents").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique()
      : null;
    const failures = eventId
      ? await ctx.db.query("automationFailures").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).collect()
      : [];
    const lid = loanId ? ctx.db.normalizeId("loans", loanId) : null;
    const reminderLogs = lid
      ? await ctx.db.query("reminderLogs").withIndex("by_loan", (q) => q.eq("loanId", lid as Id<"loans">)).collect()
      : [];
    return {
      event: event && { status: event.status, attempts: event.attempts, processedAt: event.processedAt ?? null, notifiedAt: event.notifiedAt ?? null, lastError: event.lastError ?? null },
      failures: failures.map((f) => ({ executionId: f.executionId, workflowName: f.workflowName, status: f.status, lastNodeExecuted: f.lastNodeExecuted ?? null, errorSummary: f.errorSummary })),
      reminderLogs: reminderLogs.map((r) => ({ idempotencyKey: r.idempotencyKey, status: r.status, error: r.error ?? null })),
    };
  },
});

/** CLI-only equivalent of admin.replayEvent for every failed event (admin check untouched). */
export const replayFailedEvents = internalMutation({
  args: {},
  handler: async (ctx) => {
    const failed = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) => q.eq("status", "failed"))
      .take(100);
    for (const event of failed) {
      await ctx.db.patch(event._id, { status: "pending", attempts: 0, nextAttemptAt: Date.now(), lastError: undefined, processedAt: undefined });
      await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId: event.eventId });
    }
    return failed.length;
  },
});
