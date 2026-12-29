import { mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { requireAdmin, requireUser, requireVerified } from "./users";
import { day, today, pending, record } from "./lib/events";
import { status } from "./schema";
import type { Doc, Id } from "./_generated/dataModel";

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.number(), endDate: v.number() },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const { _id: borrowerId } = await requireVerified(ctx),
      tool = await ctx.db.get(toolId);
    if (
      !tool ||
      tool.ownerId === borrowerId ||
      !tool.isAvailable ||
      tool.isDeleted
    )
      throw new ConvexError("This tool is no longer available.");
    if (
      ![startDate, endDate].every(
        (n) =>
          Number.isSafeInteger(n) &&
          n % day === 0 &&
          n >= today() &&
          n <= 253402214400000,
      ) ||
      endDate < startDate
    )
      throw new ConvexError("Check your dates.");
    let count = 0;
    for (const loan of await pending(ctx, toolId)) {
      if (loan.endDate < today())
        await record(ctx, loan, tool.name, "system", "declined", "Expired");
      else if (loan.borrowerId === borrowerId)
        throw new ConvexError("You already have a pending request.");
      else count++;
    }
    if (count >= 25) throw new ConvexError("This tool has too many requests.");
    const id = await ctx.db.insert("loans", {
      toolId,
      borrowerId,
      ownerId: tool.ownerId,
      startDate,
      endDate,
      status: "pending",
      reminderCount: 0,
    });
    await record(
      ctx,
      (await ctx.db.get(id))!,
      tool.name,
      borrowerId,
      "pending",
    );
    return id;
  },
});
function decision(next: "approved" | "declined" | "returned") {
  return mutation({
    args: { id: v.id("loans") },
    returns: v.null(),
    handler: async (ctx, { id }) => {
      const user =
          next === "approved"
            ? await requireVerified(ctx)
            : await requireUser(ctx),
        loan = await ctx.db.get(id);
      if (
        !loan ||
        loan.ownerId !== user._id ||
        loan.status !== (next === "returned" ? "approved" : "pending")
      )
        throw new ConvexError("This request cannot be changed.");
      const tool = await ctx.db.get(loan.toolId);
      if (
        !tool ||
        (tool.isDeleted && next !== "returned") ||
        tool.ownerId !== user._id ||
        tool.isAvailable === (next === "returned")
      )
        throw new ConvexError("Tool unavailable.");
      if (next === "approved") {
        if (loan.endDate < today())
          throw new ConvexError("The request has expired.");
        for (const other of await pending(ctx, tool._id))
          if (other._id !== id)
            await record(
              ctx,
              other,
              tool.name,
              "system",
              "declined",
              "Another request approved",
            );
      }
      if (next !== "declined")
        await ctx.db.patch(tool._id, {
          isAvailable: next === "returned" && !tool.isDeleted,
        });
      await record(ctx, loan, tool.name, user._id, next);
    },
  });
}
export const approve = decision("approved");
export const decline = decision("declined");
export const markReturned = decision("returned");
const result = paginationResultValidator(
  v.object({
    _id: v.id("loans"),
    toolId: v.id("tools"),
    toolName: v.string(),
    startDate: v.number(),
    endDate: v.number(),
    status,
    otherName: v.string(),
    reminderCount: v.number(),
    lastReminderAt: v.optional(v.number()),
    events: v.array(
      v.object({
        time: v.number(),
        transition: status,
        reason: v.optional(v.string()),
      }),
    ),
  }),
);
async function project(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  viewer?: Id<"users">,
) {
  const {
    _id,
    toolId,
    startDate,
    endDate,
    status,
    reminderCount,
    lastReminderAt,
    ownerId,
    borrowerId,
  } = loan;
  const history = await ctx.db
    .query("loanEvents")
    .withIndex("by_loanId_time", (q) => q.eq("loanId", _id))
    .take(4);
  const otherName = viewer
    ? ((await ctx.db.get(viewer === ownerId ? borrowerId : ownerId))
        ?.displayName ?? "Neighbor")
    : ownerId + " / " + borrowerId;
  const toolName =
    history.at(-1)?.toolName ??
    (await ctx.db.get(toolId))?.name ??
    "Retired tool";
  return {
    _id,
    toolId,
    toolName,
    otherName,
    startDate,
    endDate,
    status,
    reminderCount,
    lastReminderAt,
    events: history.map(({ time, transition, reason }) => ({
      time,
      transition,
      reason,
    })),
  };
}
export const mine = query({
  args: {
    direction: v.union(v.literal("incoming"), v.literal("outgoing")),
    paginationOpts: paginationOptsValidator,
  },
  returns: result,
  handler: async (ctx, { direction, paginationOpts }) => {
    const user = await requireUser(ctx);
    const loans = ctx.db.query("loans");
    const filtered =
      direction === "incoming"
        ? loans.withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
        : loans.withIndex("by_borrowerId", (q) => q.eq("borrowerId", user._id));
    const page = await filtered.order("desc").paginate({
      ...paginationOpts,
      numItems: Math.min(50, paginationOpts.numItems),
    });
    return {
      ...page,
      page: await Promise.all(page.page.map((l) => project(ctx, l, user._id))),
    };
  },
});
export const listAll = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: result,
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const page = await ctx.db
      .query("loans")
      .order("desc")
      .paginate({
        ...paginationOpts,
        numItems: Math.min(50, paginationOpts.numItems),
      });
    return {
      ...page,
      page: await Promise.all(page.page.map((l) => project(ctx, l))),
    };
  },
});
