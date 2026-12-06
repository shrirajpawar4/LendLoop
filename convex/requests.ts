import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { latestNotificationStatus } from "./lib/activity";
import { requireUser } from "./lib/auth";
import { appError } from "./lib/errors";
import { enqueueEvent } from "./lib/outbox";
import { partyView } from "./lib/parties";
import { requireRequestBorrower, requireRequestLender } from "./lib/permissions";
import { activeLoansForTool, photoUrlFor } from "./lib/toolOps";
import {
  rangesOverlap,
  todayUtc,
  validateMessage,
  validateRequestDates,
} from "./lib/validation";

export const create = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    validateRequestDates(args.startDate, args.endDate, todayUtc());
    const message = validateMessage(args.message);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw appError("NOT_FOUND", "Tool not found (it may have been removed).");
    if (tool.ownerId === user._id) {
      throw appError("VALIDATION", "You cannot request your own tool.");
    }
    const lender = await ctx.db.get(tool.ownerId);
    if (!lender) throw appError("NOT_FOUND", "Tool owner not found.");
    const booked = await activeLoansForTool(ctx, tool._id);
    if (booked.some((l) => rangesOverlap(l, args))) {
      throw appError("CONFLICT", "These dates are already booked for this tool.");
    }
    const requestId = await ctx.db.insert("requests", {
      toolId: tool._id,
      borrowerId: user._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      ...(message !== undefined ? { message } : {}),
      createdAt: Date.now(),
    });
    const request = await ctx.db.get(requestId);
    if (!request) throw appError("NOT_FOUND", "Request not found.");
    await enqueueEvent(ctx, {
      type: "request.created",
      request,
      recipient: lender,
      toolName: tool.name,
    });
    return requestId;
  },
});

export const cancel = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const { request } = await requireRequestBorrower(ctx, requestId);
    if (request.status !== "pending") {
      throw appError("CONFLICT", "Only pending requests can be cancelled.");
    }
    await ctx.db.patch(requestId, { status: "cancelled", decidedAt: Date.now() });
  },
});

export const approve = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const { request } = await requireRequestLender(ctx, requestId);
    if (request.status !== "pending") {
      throw appError("CONFLICT", "This request has already been decided.");
    }
    if (request.startDate < todayUtc()) {
      throw appError("CONFLICT", "This request's start date has passed.");
    }
    const tool = await ctx.db.get(request.toolId);
    if (!tool) throw appError("NOT_FOUND", "Tool no longer exists.");
    const borrower = await ctx.db.get(request.borrowerId);
    if (!borrower) throw appError("NOT_FOUND", "Borrower not found.");
    const active = await activeLoansForTool(ctx, tool._id);
    if (active.some((l) => rangesOverlap(l, request))) {
      throw appError("CONFLICT", "These dates overlap an existing loan for this tool.");
    }
    const now = Date.now();
    await ctx.db.patch(requestId, { status: "approved", decidedAt: now });
    const loanId = await ctx.db.insert("loans", {
      requestId,
      toolId: tool._id,
      borrowerId: request.borrowerId,
      lenderId: request.lenderId,
      startDate: request.startDate,
      endDate: request.endDate,
      status: "active",
      createdAt: now,
    });
    await enqueueEvent(ctx, {
      type: "request.approved",
      request: { ...request, status: "approved" },
      recipient: borrower,
      toolName: tool.name,
    });
    return loanId;
  },
});

export const decline = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, { requestId }) => {
    const { request } = await requireRequestLender(ctx, requestId);
    if (request.status !== "pending") {
      throw appError("CONFLICT", "This request has already been decided.");
    }
    const tool = await ctx.db.get(request.toolId);
    const borrower = await ctx.db.get(request.borrowerId);
    if (!borrower) throw appError("NOT_FOUND", "Borrower not found.");
    await ctx.db.patch(requestId, { status: "declined", decidedAt: Date.now() });
    await enqueueEvent(ctx, {
      type: "request.declined",
      request: { ...request, status: "declined" },
      recipient: borrower,
      toolName: tool?.name ?? "Deleted tool",
    });
  },
});

/** Latest notification status for a request (null when no event exists). Status only, no payload. */
async function notificationFor(ctx: QueryCtx, request: Doc<"requests">) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_subject", (q) => q.eq("subjectType", "request").eq("subjectId", request._id as string))
    .take(10);
  return latestNotificationStatus(events);
}

/** Requests I made. Tolerates deleted tools. Lender shown by name only. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();
    const myLoans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    return await Promise.all(
      requests.map(async (r) => {
        const tool = await ctx.db.get(r.toolId);
        const lender = await ctx.db.get(r.lenderId);
        const loan = myLoans.find((l) => l.requestId === r._id);
        return {
          _id: r._id,
          toolId: r.toolId,
          toolName: tool?.name ?? "Deleted tool",
          toolDeleted: tool === null,
          toolPhotoUrl: tool ? await photoUrlFor(ctx, tool) : null,
          toolCategory: tool?.category ?? null,
          lender: partyView(lender, user._id),
          startDate: r.startDate,
          endDate: r.endDate,
          status: r.status,
          message: r.message,
          createdAt: r.createdAt,
          decidedAt: r.decidedAt,
          loanId: loan?._id ?? null,
          notification: await notificationFor(ctx, r),
        };
      }),
    );
  },
});

/** Pending requests on my tools. Borrower shown by name + trusted flag only. */
export const listIncoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_lender_status", (q) => q.eq("lenderId", user._id).eq("status", "pending"))
      .order("desc")
      .collect();
    return await Promise.all(
      requests.map(async (r) => {
        const tool = await ctx.db.get(r.toolId);
        const borrower = await ctx.db.get(r.borrowerId);
        return {
          _id: r._id,
          toolId: r.toolId,
          toolName: tool?.name ?? "Deleted tool",
          toolPhotoUrl: tool ? await photoUrlFor(ctx, tool) : null,
          toolCategory: tool?.category ?? null,
          borrower: partyView(borrower, user._id),
          startDate: r.startDate,
          endDate: r.endDate,
          status: r.status,
          message: r.message,
          createdAt: r.createdAt,
          notification: await notificationFor(ctx, r),
        };
      }),
    );
  },
});
