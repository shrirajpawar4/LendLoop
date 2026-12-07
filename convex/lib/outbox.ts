import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { isDemoSeedUser } from "./seed";

export type OutboxEventType = "request.created" | "request.approved" | "request.declined";

/**
 * Inserts an outbox row and schedules delivery to n8n (internal.automation.deliver).
 * Payload is data-minimized: recipient email/name, tool name, request id + dates.
 */
export async function enqueueEvent(
  ctx: MutationCtx,
  args: {
    type: OutboxEventType;
    request: Doc<"requests">;
    recipient: Doc<"users">;
    toolName: string;
  },
) {
  // Seeded demo neighbours have fake addresses; emailing them would bounce. Skip the event
  // entirely (each event has exactly one recipient); in-app/activity state is unaffected.
  if (isDemoSeedUser(args.recipient)) return null;
  const now = Date.now();
  const eventId = crypto.randomUUID();
  const payload = {
    eventId,
    type: args.type,
    occurredAt: new Date(now).toISOString(),
    recipient: { email: args.recipient.email, name: args.recipient.name },
    tool: { name: args.toolName },
    request: {
      id: args.request._id as string,
      startDate: args.request.startDate,
      endDate: args.request.endDate,
    },
  };
  await ctx.db.insert("automationEvents", {
    eventId,
    type: args.type,
    payload,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    subjectType: "request",
    subjectId: args.request._id as string,
    createdAt: now,
  });
  await ctx.scheduler.runAfter(0, internal.automation.deliver, { eventId });
  return eventId;
}
