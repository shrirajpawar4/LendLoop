import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const categoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("automotive"),
  v.literal("other"),
);

export const conditionValidator = v.union(
  v.literal("new"),
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    emailVerified: v.boolean(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    isTrustedLender: v.boolean(),
    // True once the user has set their own display name (users.updateProfile); ensureUser then stops
    // overwriting it from the Clerk claim.
    nameEdited: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_email", ["email"])
    .searchIndex("search_name", { searchField: "name" }),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    photoId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_photo", ["photoId"]),

  requests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("cancelled"),
    ),
    message: v.optional(v.string()),
    createdAt: v.number(),
    decidedAt: v.optional(v.number()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender_status", ["lenderId", "status"]),

  loans: defineTable({
    requestId: v.id("requests"),
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(v.literal("active"), v.literal("returned")),
    returnedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_endDate", ["status", "endDate"]),

  automationEvents: defineTable({
    eventId: v.string(),
    type: v.union(
      v.literal("request.created"),
      v.literal("request.approved"),
      v.literal("request.declined"),
    ),
    payload: v.any(),
    status: v.union(
      v.literal("pending"),
      v.literal("delivering"),
      v.literal("delivered"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    nextAttemptAt: v.number(),
    lastError: v.optional(v.string()),
    subjectType: v.union(v.literal("request"), v.literal("loan")),
    subjectId: v.string(),
    createdAt: v.number(),
    deliveredAt: v.optional(v.number()),
    processedAt: v.optional(v.number()),
    notifiedAt: v.optional(v.number()),
  })
    .index("by_eventId", ["eventId"])
    .index("by_status_nextAttempt", ["status", "nextAttemptAt"])
    .index("by_subject", ["subjectType", "subjectId"]),

  reminderLogs: defineTable({
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    borrowerId: v.id("users"),
    dueDate: v.string(),
    status: v.union(v.literal("claimed"), v.literal("sent"), v.literal("failed")),
    claimedAt: v.number(),
    sentAt: v.optional(v.number()),
    error: v.optional(v.string()),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  automationFailures: defineTable({
    executionId: v.string(),
    workflowName: v.string(),
    failedAt: v.number(),
    errorSummary: v.string(),
    retryOf: v.optional(v.string()),
    lastNodeExecuted: v.optional(v.string()),
    eventId: v.optional(v.string()),
    status: v.union(v.literal("open"), v.literal("replayed"), v.literal("dismissed")),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_eventId", ["eventId"])
    .index("by_executionId", ["executionId"]),
});
