import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  query,
  action,
  mutation,
  internalMutation,
  type QueryCtx,
} from "./_generated/server";
import { role } from "./schema";

export async function verifiedPrimary(
  clerkId: string,
): Promise<{ email: string; displayName: string }> {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new ConvexError("Identity service unavailable");
  const response = await fetch(
    "https://api.clerk.com/v1/users/" + encodeURIComponent(clerkId),
    {
      headers: { Authorization: "Bearer " + secret },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (response.status === 404)
    throw new ConvexError("A verified primary email is required");
  if (!response.ok) throw new ConvexError("Identity service unavailable");
  const profile = await response.json();
  const primary = profile.email_addresses?.find(
    (item: { id: string }) => item.id === profile.primary_email_address_id,
  );
  if (
    profile.id !== clerkId ||
    profile.banned ||
    profile.locked ||
    !profile.primary_email_address_id ||
    primary?.verification?.status !== "verified" ||
    typeof primary.email_address !== "string" ||
    !primary.email_address.trim()
  )
    throw new ConvexError("A verified primary email is required");
  return {
    email: primary.email_address,
    displayName:
      [profile.first_name, profile.last_name]
        .filter(Boolean)
        .join(" ")
        .trim()
        .slice(0, 100) || "Neighbor",
  };
}

function bySubject(ctx: QueryCtx, clerkId: string) {
  return ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
    .unique();
}
async function current(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity ? bySubject(ctx, identity.subject) : null;
}
export async function requireUser(ctx: QueryCtx) {
  const user = await current(ctx);
  if (!user) throw new ConvexError("Sign in and verify your account");
  return user;
}
export async function requireAdmin(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new ConvexError("Admin access required");
  return user;
}

export const sync = action({
  args: {},
  returns: v.id("users"),
  handler: async (ctx): Promise<Id<"users">> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Sign in required");
    const clerkId = identity.subject;
    const { displayName } = await verifiedPrimary(clerkId);
    return ctx.runMutation(internal.users.upsert, { clerkId, displayName });
  },
});
export const upsert = internalMutation({
  args: { clerkId: v.string(), displayName: v.string() },
  returns: v.id("users"),
  handler: async (ctx, { clerkId, displayName }) => {
    const user = await bySubject(ctx, clerkId);
    if (!user)
      return ctx.db.insert("users", {
        clerkId,
        displayName,
        role: "user",
        isTrustedLender: false,
      });
    await ctx.db.patch("users", user._id, { displayName });
    return user._id;
  },
});
export const bootstrapAdmin = internalMutation({
  args: { clerkId: v.string() },
  returns: v.null(),
  handler: async (ctx, { clerkId }) => {
    const user = await bySubject(ctx, clerkId);
    if (!user) throw new ConvexError("Account missing");
    await ctx.db.patch("users", user._id, { role: "admin" });
    return null;
  },
});
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), value: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, value }) => {
    await requireAdmin(ctx);
    await ctx.db.patch("users", userId, { isTrustedLender: value });
    return null;
  },
});
const member = v.object({
  _id: v.id("users"),
  role,
  displayName: v.string(),
  isTrustedLender: v.boolean(),
});
function project({ _id, role, displayName, isTrustedLender }: Doc<"users">) {
  return { _id, role, displayName, isTrustedLender };
}
export const me = query({
  args: {},
  returns: v.union(member, v.null()),
  handler: async (ctx) => {
    const user = await current(ctx);
    return user ? project(user) : null;
  },
});
export async function requireVerified(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.emailVerified !== true)
    throw new ConvexError("A verified email is required");
  return requireUser(ctx);
}
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    v.object({ _id: v.id("users"), isTrustedLender: v.boolean() }),
  ),
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("users")
      .paginate({
        ...paginationOpts,
        numItems: Math.min(paginationOpts.numItems, 100),
      });
    return {
      ...result,
      page: result.page.map(({ _id, isTrustedLender }) => ({
        _id,
        isTrustedLender,
      })),
    };
  },
});
