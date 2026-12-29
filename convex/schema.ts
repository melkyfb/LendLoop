import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const category = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);
export const condition = v.union(
  v.literal("new"),
  v.literal("good"),
  v.literal("fair"),
);
export const role = v.union(v.literal("user"), v.literal("admin"));
export const status = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);
export const transition = status;
export default defineSchema({
  users: defineTable({
    fixtureRole: v.optional(
      v.union(
        v.literal("owner"),
        v.literal("borrower"),
        v.literal("secondBorrower"),
        v.literal("admin"),
      ),
    ),
    clerkId: v.string(),
    displayName: v.string(),
    role,
    isTrustedLender: v.boolean(),
  }).index("by_clerkId", ["clerkId"]),
  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    isAvailable: v.boolean(),
    isDeleted: v.boolean(),
  })
    .index("by_ownerId", ["ownerId", "isDeleted"])
    .index("by_public_category", ["isDeleted", "isAvailable", "category"])
    .index("by_active_category", ["isDeleted", "category"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["isDeleted", "isAvailable", "category"],
    }),
  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.number(),
    endDate: v.number(),
    status,
    lastReminderAt: v.optional(v.number()),
    reminderCount: v.number(),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_borrowerId", ["borrowerId"])
    .index("by_toolId_status", ["toolId", "status"])
    .index("by_status_endDate", ["status", "endDate"]),
  loanEvents: defineTable({
    loanId: v.id("loans"),
    actor: v.union(v.id("users"), v.literal("system")),
    transition,
    time: v.number(),
    toolName: v.string(),
    reason: v.optional(v.string()),
  }).index("by_loanId_time", ["loanId", "time"]),
  deliveries: defineTable({
    key: v.string(),
    loanId: v.id("loans"),
    eventId: v.optional(v.id("loanEvents")),
    recipientId: v.id("users"),
    state: v.union(
      v.literal("queued"),
      v.literal("claimed"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("review"),
    ),
    attempts: v.number(),
    leaseExpiresAt: v.optional(v.number()),
    time: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_state_time", ["state", "time"]),
  automationLogs: defineTable({
    idempotencyKey: v.string(),
    loanId: v.optional(v.id("loans")),
    eventType: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder"),
      v.literal("workflow_error"),
    ),
    status: v.union(v.literal("sent"), v.literal("failed")),
    time: v.number(),
    code: v.string(),
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_loanId_time", ["loanId", "time"]),
});
