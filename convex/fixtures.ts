import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { day, today } from "./lib/events";

const args = {
  owner: v.string(),
  borrower: v.string(),
  secondBorrower: v.string(),
  admin: v.string(),
};
const roles = ["owner", "borrower", "secondBorrower", "admin"] as const;
type Role = (typeof roles)[number];
async function subjects(ctx: MutationCtx, values: Record<Role, string>) {
  if (process.env.LENDLOOP_FIXTURES !== "development")
    throw Error("Development fixtures disabled");
  const ids = Object.values(values);
  if (
    new Set(ids).size !== 4 ||
    ids.some((id) => !id.trim() || id !== id.trim())
  )
    throw Error("Use four distinct test subjects");
  return Promise.all(
    roles.map(async (fixtureRole) => {
      const clerkId = values[fixtureRole];
      const existing = await ctx.db
        .query("users")
        .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
        .unique();
      return { fixtureRole, clerkId, existing };
    }),
  );
}

export const seed = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, values) => {
    const accounts = await subjects(ctx, values);
    if (accounts.some((a) => a.existing))
      throw Error("Use unused test subjects");
    const [ownerId, , borrowerId] = await Promise.all(
      accounts.map(({ fixtureRole, clerkId }, i) =>
        ctx.db.insert("users", {
          clerkId,
          fixtureRole,
          displayName: ["Eli Brooks", "Maya Chen", "Sam Rivera", "Alex Morgan"][
            i
          ],
          role: fixtureRole === "admin" ? "admin" : "user",
          isTrustedLender: fixtureRole === "owner",
        }),
      ),
    );
    const common = {
      ownerId,
      category: "power_tools",
      condition: "good",
      isDeleted: false,
    } as const;
    await ctx.db.insert("tools", {
      ...common,
      name: "Cordless drill",
      description: "18V with two batteries and charger.",
      isAvailable: true,
    });
    const toolName = "Pressure washer";
    const toolId = await ctx.db.insert("tools", {
      ...common,
      name: toolName,
      description: "Includes a hose and two spray tips.",
      isAvailable: false,
    });
    const startDate = today() - 5 * day;
    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId,
      borrowerId,
      startDate,
      endDate: today() - 2 * day,
      status: "approved",
      reminderCount: 0,
    });
    await ctx.db.insert("loanEvents", {
      loanId,
      toolName,
      actor: borrowerId,
      time: startDate - day,
      transition: "pending",
    });
    await ctx.db.insert("loanEvents", {
      loanId,
      toolName,
      actor: ownerId,
      time: startDate,
      transition: "approved",
    });
    return null;
  },
});

// Limit cleanup to small development deployments. Aborting rolls back every delete.
function bounded<T>(rows: T[]) {
  if (rows.length > 1000)
    throw Error("Development dataset exceeds cleanup limit");
  return rows;
}
export const reset = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, values) => {
    const users = new Set<Id<"users">>();
    for (const { existing, fixtureRole } of await subjects(ctx, values)) {
      if (existing?.fixtureRole !== fixtureRole)
        throw Error("Fixture subject mismatch");
      users.add(existing._id);
    }
    const loans = new Set<Id<"loans">>();
    for (const loan of bounded(await ctx.db.query("loans").take(1001))) {
      if (users.has(loan.ownerId) !== users.has(loan.borrowerId))
        throw Error("Loan involves a non-fixture account");
      if (users.has(loan.ownerId)) loans.add(loan._id);
    }
    for (const table of [
      "deliveries",
      "automationLogs",
      "loanEvents",
    ] as const) {
      for (const row of bounded(await ctx.db.query(table).take(1001))) {
        if (row.loanId && loans.has(row.loanId))
          await ctx.db.delete(table, row._id);
      }
    }
    for (const id of loans) await ctx.db.delete("loans", id);
    for (const id of users) {
      for (const tool of bounded(
        await ctx.db
          .query("tools")
          .withIndex("by_ownerId", (q) => q.eq("ownerId", id))
          .take(1001),
      ))
        await ctx.db.delete("tools", tool._id);
      await ctx.db.delete("users", id);
    }
    return null;
  },
});
