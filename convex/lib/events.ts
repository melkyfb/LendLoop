import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
export const day = 86400000;
export const today = () => Math.floor(Date.now() / day) * day;
export function pending(ctx: MutationCtx, toolId: Id<"tools">) {
  return ctx.db
    .query("loans")
    .withIndex("by_toolId_status", (q) =>
      q.eq("toolId", toolId).eq("status", "pending"),
    )
    .take(26);
}
export async function record(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  toolName: string,
  actor: Id<"users"> | "system",
  transition: Doc<"loans">["status"],
  reason?: string,
) {
  const time = Date.now(),
    loanId = loan._id;
  if (transition !== "pending")
    await ctx.db.patch(loanId, { status: transition });
  const eventId = await ctx.db.insert("loanEvents", {
    loanId,
    actor,
    transition,
    time,
    toolName,
    reason,
  });
  await ctx.db.insert("deliveries", {
    key: eventId,
    eventId,
    loanId,
    recipientId: transition === "pending" ? loan.ownerId : loan.borrowerId,
    state: "queued",
    time,
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.automation.dispatch, {
    key: eventId,
  });
}
