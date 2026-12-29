import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireAdmin, verifiedPrimary } from "./users";
import { sign } from "./lib/signing";

const byKey = (ctx: QueryCtx, key: string) =>
  ctx.db
    .query("deliveries")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
const today = () => Math.floor(Date.now() / 86400000) * 86400000;
const lease = 300000;
async function record(
  ctx: MutationCtx,
  d: Doc<"deliveries">,
  state: "sent" | "failed" | "review",
  code: string,
) {
  await ctx.db.patch(d._id, { state });
  await ctx.db.insert("automationLogs", {
    idempotencyKey: d.key,
    loanId: d.loanId,
    time: Date.now(),
    status: state === "sent" ? "sent" : "failed",
    eventType: d.eventId ? "request_notification" : "overdue_reminder",
    code,
  });
}

export const logs = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return (await ctx.db.query("automationLogs").order("desc").take(100)).map(
      ({ time, eventType, status, code }) => ({
        time,
        eventType,
        status,
        code,
      }),
    );
  },
});

export const overdue = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const result = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) =>
        q.eq("status", "approved").lt("endDate", today()),
      )
      .paginate({ cursor, numItems: 20 });
    const page = await Promise.all(
      result.page.map(async (loan) => ({
        loanId: loan._id,
        toolName: (await ctx.db.get(loan.toolId))!.name,
        clerkId: (await ctx.db.get(loan.borrowerId))!.clerkId,
        dueDate: new Date(loan.endDate).toISOString(),
      })),
    );
    return {
      page,
      isDone: result.isDone,
      continueCursor: result.isDone ? null : result.continueCursor,
    };
  },
});

export const expire = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const d = await byKey(ctx, key);
    if (d?.state === "claimed" && d.leaseExpiresAt! <= Date.now())
      await record(ctx, d, "review", "LEASE_EXPIRED");
  },
});

export const claim = internalMutation({
  args: { key: v.string(), loanId: v.string() },
  handler: async (ctx, { key, loanId }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    if (!id) return false;
    const d = await byKey(ctx, key);
    const time = Date.now(),
      leaseExpiresAt = time + lease;
    if (d) {
      if (d.state !== "queued" || d.loanId !== id || d.eventId !== key)
        return false;
      await ctx.db.patch(d._id, { state: "claimed", leaseExpiresAt, time });
    } else {
      if (
        key !==
        "reminder:" + id + ":" + new Date(time).toISOString().slice(0, 10)
      )
        return false;
      const loan = await ctx.db.get(id);
      if (!loan || loan.status !== "approved" || loan.endDate >= today())
        return false;
      await ctx.db.insert("deliveries", {
        key,
        loanId: id,
        state: "claimed",
        attempts: 1,
        time,
        leaseExpiresAt,
        recipientId: loan.borrowerId,
      });
    }
    await ctx.scheduler.runAfter(lease, internal.automation.expire, { key });
    return true;
  },
});

export const outcome = internalMutation({
  args: {
    key: v.string(),
    loanId: v.string(),
    reminder: v.boolean(),
    status: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("review"),
    ),
  },
  handler: async (ctx, { key, loanId, reminder, status }) => {
    const d = await byKey(ctx, key);
    if (
      !d ||
      d.loanId !== loanId ||
      !!d.eventId === reminder ||
      !d.leaseExpiresAt
    )
      return false;
    if (d.state === status && status !== "review") return true;
    if (d.state !== "claimed") {
      // Only an automatic timeout can be resolved by a late signed receipt.
      if (d.state !== "review") return false;
      const latest = await ctx.db
        .query("automationLogs")
        .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", key))
        .order("desc")
        .first();
      if (latest?.code !== "LEASE_EXPIRED") return status === "review";
    }
    await record(ctx, d, status, status.toUpperCase());
    if (reminder && status === "sent") {
      const loan = (await ctx.db.get(d.loanId))!;
      await ctx.db.patch(d.loanId, {
        reminderCount: loan.reminderCount + 1,
        lastReminderAt: Math.max(loan.lastReminderAt ?? 0, d.time),
      });
    }
    return true;
  },
});

export const workflowError = internalMutation({
  args: {
    executionId: v.string(),
    node: v.union(
      v.literal("Notify"),
      v.literal("Remind"),
      v.literal("Unknown"),
    ),
  },
  handler: async (ctx, { executionId, node }) => {
    const idempotencyKey = "error:" + executionId,
      code = "WORKFLOW_FAILED_" + node;
    const old = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotencyKey", (q) =>
        q.eq("idempotencyKey", idempotencyKey),
      )
      .unique();
    if (old) return old.code === code;
    await ctx.db.insert("automationLogs", {
      idempotencyKey,
      eventType: "workflow_error",
      time: Date.now(),
      status: "failed",
      code,
    });
    return true;
  },
});

export const begin = internalMutation({
  args: { key: v.string(), expected: v.optional(v.number()) },
  handler: async (ctx, { key, expected = 0 }) => {
    const d = await byKey(ctx, key);
    if (
      !d?.eventId ||
      d.state !== "queued" ||
      d.attempts !== expected ||
      d.attempts >= 4
    )
      return null;
    const event = (await ctx.db.get(d.eventId))!,
      loan = (await ctx.db.get(d.loanId))!;
    await ctx.db.patch(d._id, { attempts: d.attempts + 1, time: Date.now() });
    // Commit a recovery job before doing network I/O. A claim or a newer
    // attempt makes it harmless even if the action dies without cleanup.
    const attempt = d.attempts + 1;
    const watchdog: Id<"_scheduled_functions"> = await ctx.scheduler.runAfter(
      60000,
      internal.automation.result,
      { key, attempt, retry: true, code: "DISPATCH_TIMEOUT" },
    );
    return {
      watchdog,
      attempt,
      clerkId: (await ctx.db.get(d.recipientId))!.clerkId,
      eventId: d.eventId,
      loanId: d.loanId,
      toolName: event.toolName,
      status: event.transition,
      dueDate: new Date(loan.endDate).toISOString(),
    };
  },
});

export const result = internalMutation({
  args: {
    key: v.string(),
    attempt: v.number(),
    watchdog: v.optional(v.id("_scheduled_functions")),
    retry: v.boolean(),
    code: v.string(),
  },
  handler: async (ctx, { key, retry, code, attempt, watchdog }) => {
    const d = await byKey(ctx, key);
    if (!d || d.state !== "queued" || d.attempts !== attempt) return;
    if (
      watchdog &&
      (await ctx.db.system.get(watchdog))?.state.kind === "pending"
    )
      await ctx.scheduler.cancel(watchdog);
    if (retry && d.attempts < 4)
      await ctx.scheduler.runAfter(
        1000 * 2 ** d.attempts,
        internal.automation.dispatch,
        { key, expected: attempt },
      );
    else await record(ctx, d, "failed", code);
  },
});

export const dispatch = internalAction({
  args: { key: v.string(), expected: v.optional(v.number()) },
  handler: async (ctx, { key, expected }): Promise<void> => {
    const data = await ctx.runMutation(internal.automation.begin, {
      key,
      expected,
    });
    if (!data) return;
    const { watchdog, attempt, clerkId, ...event } = data;
    const url = process.env.N8N_WEBHOOK_URL,
      secret = process.env.EVENT_SECRET;
    let code = "CONFIG_MISSING",
      retry = false;
    if (
      url &&
      secret &&
      (url.startsWith("https://") ||
        (process.env.LENDLOOP_LOCAL_DOCKER === "1" &&
          url === "http://n8n:5678/webhook/lendloop-events"))
    ) {
      retry = true;
      try {
        code = "EMAIL_UNAVAILABLE";
        const { email } = await verifiedPrimary(clerkId);
        code = "WEBHOOK_FAILED";
        const body = JSON.stringify({ ...event, recipientEmail: email }),
          stamp = Math.floor(Date.now() / 1000);
        const response = await fetch(url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          body,
          headers: {
            "Content-Type": "application/json",
            "X-LendLoop-Timestamp": String(stamp),
            "X-LendLoop-Signature": await sign(body, stamp, secret),
          },
        });
        if (response.ok) {
          code = "UNCLAIMED";
          retry = false;
        } else retry = response.status === 429 || response.status >= 500;
      } catch {
        /* Never persist provider errors or addresses. */
      }
    }
    await ctx.runMutation(internal.automation.result, {
      key,
      retry,
      code,
      watchdog,
      attempt,
    });
  },
});

// A scheduled action can stop before its first mutation installs the watchdog.
export const recoverQueue = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx): Promise<number> => {
    const time = Date.now();
    const stale = await ctx.db
      .query("deliveries")
      .withIndex("by_state_time", (q) =>
        q.eq("state", "queued").lt("time", time - 300000),
      )
      .take(50);
    for (const job of stale) {
      if (job.attempts >= 4) {
        await record(ctx, job, "failed", "DISPATCH_TIMEOUT");
        continue;
      }
      await ctx.db.patch(job._id, { time });
      await ctx.scheduler.runAfter(0, internal.automation.dispatch, {
        key: job.key,
        expected: job.attempts,
      });
    }
    return stale.length;
  },
});
