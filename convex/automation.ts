import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { appConfig } from "../config/app.config";
import { EVENT_ID_HEADER, SIGNATURE_HEADER, TIMESTAMP_HEADER, sign, signatureHeaderValue } from "./lib/hmac";
import { getEnvironment } from "./lib/runtime";
import { getOptionalSecret } from "./lib/secrets";
import { isPlaceholder } from "../config/environment";
import { isDemoSeedUser } from "./lib/seed";
import { isOverdue, todayUtc } from "./lib/validation";

const STUCK_DELIVERING_MS = 5 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;
const MAX_FAILURE_SUMMARY = 1000;

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 3)}...` : s);

// ---------------------------------------------------------------------------
// Outbound delivery (Convex -> n8n), signed with N8N_WEBHOOK_SECRET
// ---------------------------------------------------------------------------

/**
 * Claims an event for delivery. Returns its payload, or null when it must not be delivered now
 * (missing, already delivered/failed, mid-flight, or not yet due).
 */
export const beginDelivery = internalMutation({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return null;
    const now = Date.now();
    const stuck = event.status === "delivering" && event.nextAttemptAt <= now - STUCK_DELIVERING_MS;
    if (event.status !== "pending" && !stuck) return null;
    if (event.status === "pending" && event.nextAttemptAt > now) return null;
    // nextAttemptAt doubles as the delivery lease start while status is "delivering".
    await ctx.db.patch(event._id, { status: "delivering", nextAttemptAt: now });
    return { payload: event.payload as unknown };
  },
});

export const markDelivered = internalMutation({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return;
    await ctx.db.patch(event._id, { status: "delivered", deliveredAt: Date.now(), lastError: undefined });
  },
});

/** Terminal failure with no retries (e.g. missing config). Replayable from the admin UI. */
export const markFailed = internalMutation({
  args: { eventId: v.string(), error: v.string() },
  handler: async (ctx, { eventId, error }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return;
    await ctx.db.patch(event._id, { status: "failed", lastError: truncate(error, MAX_ERROR_LENGTH) });
  },
});

/** attempts++; retry with exponential backoff until the configured max, then fail. */
export const markAttemptFailed = internalMutation({
  args: { eventId: v.string(), error: v.string() },
  handler: async (ctx, { eventId, error }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return;
    const attempts = event.attempts + 1;
    const lastError = truncate(error, MAX_ERROR_LENGTH);
    if (attempts >= appConfig.webhook.outboxMaxAttempts) {
      await ctx.db.patch(event._id, { attempts, status: "failed", lastError });
      return;
    }
    const nextAttemptAt = Date.now() + 2 ** attempts * appConfig.webhook.backoffBaseSeconds * 1000;
    await ctx.db.patch(event._id, { attempts, status: "pending", lastError, nextAttemptAt });
    await ctx.scheduler.runAt(nextAttemptAt, internal.automation.deliver, { eventId });
  },
});

export const deliver = internalAction({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }): Promise<void> => {
    const begun = await ctx.runMutation(internal.automation.beginDelivery, { eventId });
    if (!begun) return;

    const secret = getOptionalSecret("N8N_WEBHOOK_SECRET");
    const url: string = getEnvironment().n8nWebhookUrl;
    if (!secret || !url || isPlaceholder(url)) {
      await ctx.runMutation(internal.automation.markFailed, {
        eventId,
        error: !secret
          ? "N8N_WEBHOOK_SECRET is not set. Run: npx convex env set N8N_WEBHOOK_SECRET <value>, then replay."
          : "n8n webhook URL is not configured (config/app.config.ts environments.production.n8nWebhookUrl, see DEPLOY.md).",
      });
      return;
    }

    const body = JSON.stringify(begun.payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(secret, timestamp, body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), appConfig.webhook.deliveryTimeoutSeconds * 1000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: signatureHeaderValue(signature),
          [EVENT_ID_HEADER]: eventId,
        },
        body,
        signal: controller.signal,
      });
      if (res.ok) {
        await ctx.runMutation(internal.automation.markDelivered, { eventId });
      } else {
        await ctx.runMutation(internal.automation.markAttemptFailed, {
          eventId,
          error: `n8n responded with HTTP ${res.status}`,
        });
      }
    } catch (err) {
      const message = err instanceof Error && err.name === "AbortError"
        ? `Delivery timed out after ${appConfig.webhook.deliveryTimeoutSeconds}s`
        : `Delivery failed: ${err instanceof Error ? err.message : "unknown error"}`;
      await ctx.runMutation(internal.automation.markAttemptFailed, { eventId, error: message });
    } finally {
      clearTimeout(timer);
    }
  },
});

/** Cron: re-drive due pending events and events stuck in "delivering". */
export const redrive = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const due = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) => q.eq("status", "pending").lte("nextAttemptAt", now))
      .take(100);
    const stuck = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttempt", (q) =>
        q.eq("status", "delivering").lte("nextAttemptAt", now - STUCK_DELIVERING_MS),
      )
      .take(100);
    for (const event of [...due, ...stuck]) {
      await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId: event.eventId });
    }
    return due.length + stuck.length;
  },
});

// ---------------------------------------------------------------------------
// Inbound (n8n -> Convex). Called only from convex/http.ts after signature verification.
// ---------------------------------------------------------------------------

/**
 * Claims are leases, and dedupe happens on SUCCESS only. An event is "already_sent" once n8n reports
 * "sent" (notifiedAt), "in_progress" while a claim is younger than claimLeaseSeconds, and otherwise
 * claimable again, so a failed or crashed n8n run never loses a notification.
 * Residual window: if the email was sent but the result write failed, a later retry can send a
 * duplicate. This is at-least-once delivery, deduped on success.
 */
const leaseMs = () => appConfig.webhook.claimLeaseSeconds * 1000;

export const claimEvent = internalMutation({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return { found: false as const };
    const now = Date.now();
    if (event.notifiedAt !== undefined) return { found: true as const, claimed: false, reason: "already_sent" };
    if (event.processedAt !== undefined && event.processedAt > now - leaseMs()) {
      return { found: true as const, claimed: false, reason: "in_progress" };
    }
    await ctx.db.patch(event._id, { processedAt: now });
    return { found: true as const, claimed: true };
  },
});

export const recordEventResult = internalMutation({
  args: { eventId: v.string(), status: v.union(v.literal("sent"), v.literal("failed")), error: v.optional(v.string()) },
  handler: async (ctx, { eventId, status, error }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (!event) return { found: false };
    const now = Date.now();
    if (status === "sent") {
      await ctx.db.patch(event._id, {
        status: "delivered",
        deliveredAt: event.deliveredAt ?? now,
        processedAt: event.processedAt ?? now,
        notifiedAt: event.notifiedAt ?? now,
        lastError: undefined,
      });
    } else {
      await ctx.db.patch(event._id, {
        status: "failed",
        lastError: truncate(error ?? "n8n reported a failure.", MAX_ERROR_LENGTH),
        processedAt: undefined,
      });
    }
    return { found: true };
  },
});

/** Overdue active loans with minimal fields (no ids beyond loanId). */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "active").lt("endDate", today))
      .take(500);
    const out: Array<{
      loanId: string;
      dueDate: string;
      borrower: { email: string; name: string };
      tool: { name: string };
    }> = [];
    for (const loan of loans) {
      const borrower = await ctx.db.get(loan.borrowerId);
      const tool = await ctx.db.get(loan.toolId);
      if (!borrower || isDemoSeedUser(borrower)) continue;
      out.push({
        loanId: loan._id as string,
        dueDate: loan.endDate,
        borrower: { email: borrower.email, name: borrower.name },
        tool: { name: tool?.name ?? "Deleted tool" },
      });
    }
    return out;
  },
});

/** Atomic reminder claim. Re-checks the loan is still active and overdue in the same mutation. */
export const claimReminder = internalMutation({
  args: { loanId: v.string(), dueDate: v.string() },
  handler: async (ctx, { loanId, dueDate }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    const loan = id ? await ctx.db.get(id) : null;
    if (!loan) return { claimed: false as const, reason: "loan_not_found" };
    const borrower = await ctx.db.get(loan.borrowerId);
    if (borrower && isDemoSeedUser(borrower)) return { claimed: false as const, reason: "demo_recipient" };
    if (loan.status !== "active") return { claimed: false as const, reason: "loan_returned" };
    if (!isOverdue(loan, todayUtc())) return { claimed: false as const, reason: "not_overdue" };
    if (loan.endDate !== dueDate) return { claimed: false as const, reason: "due_date_mismatch" };
    const idempotencyKey = `overdue:${loan._id}:${dueDate}`;
    const existing = await ctx.db
      .query("reminderLogs")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    const now = Date.now();
    if (existing) {
      if (existing.status === "sent") return { claimed: false as const, reason: "already_sent" };
      if (existing.status === "claimed" && existing.claimedAt > now - leaseMs()) {
        return { claimed: false as const, reason: "in_progress" };
      }
      // failed, or a stale/abandoned claim: re-claim the same row.
      await ctx.db.patch(existing._id, { status: "claimed", claimedAt: now, error: undefined });
      return { claimed: true as const, idempotencyKey };
    }
    await ctx.db.insert("reminderLogs", {
      idempotencyKey,
      loanId: loan._id,
      borrowerId: loan.borrowerId,
      dueDate,
      status: "claimed",
      claimedAt: now,
    });
    return { claimed: true as const, idempotencyKey };
  },
});

export const recordReminderResult = internalMutation({
  args: { idempotencyKey: v.string(), status: v.union(v.literal("sent"), v.literal("failed")), error: v.optional(v.string()) },
  handler: async (ctx, { idempotencyKey, status, error }) => {
    const log = await ctx.db
      .query("reminderLogs")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (!log) return { found: false };
    if (status === "sent") {
      await ctx.db.patch(log._id, { status: "sent", sentAt: Date.now(), error: undefined });
    } else {
      await ctx.db.patch(log._id, { status: "failed", error: truncate(error ?? "n8n reported a failure.", MAX_ERROR_LENGTH) });
    }
    return { found: true };
  },
});

export const recordFailure = internalMutation({
  args: {
    executionId: v.string(),
    workflowName: v.string(),
    failedAt: v.number(),
    errorSummary: v.string(),
    retryOf: v.optional(v.string()),
    lastNodeExecuted: v.optional(v.string()),
    eventId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationFailures")
      .withIndex("by_executionId", (q) => q.eq("executionId", args.executionId))
      .first();
    if (existing) return { duplicate: true };
    await ctx.db.insert("automationFailures", {
      ...args,
      errorSummary: truncate(args.errorSummary, MAX_FAILURE_SUMMARY),
      status: "open",
      createdAt: Date.now(),
    });
    return { duplicate: false };
  },
});
