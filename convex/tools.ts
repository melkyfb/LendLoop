import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v, type Infer } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { category, condition } from "./schema";
import { requireVerified, requireUser } from "./users";

const filters = v.object({
  search: v.optional(v.string()),
  category: v.optional(category),
  paginationOpts: paginationOptsValidator,
});
const publicFields = { _id: v.id("tools"), name: v.string(), category };
export const memberFields = {
  ...publicFields,
  description: v.string(),
  condition,
  isAvailable: v.boolean(),
  isDeleted: v.boolean(),
  owned: v.boolean(),
  isTrustedLender: v.boolean(),
};

function activePage(
  ctx: QueryCtx,
  { search, category, paginationOpts }: Infer<typeof filters>,
  publicOnly = false,
) {
  const name = search?.trim();
  const { numItems, cursor } = paginationOpts;
  if (
    !Number.isInteger(numItems) ||
    numItems < 1 ||
    numItems > 100 ||
    (name?.length ?? 0) > 80
  )
    throw new Error("Invalid filters");
  const tools = ctx.db.query("tools");
  const results = name
    ? tools.withSearchIndex("search_name", (q) => {
        let active = q.search("name", name).eq("isDeleted", false);
        if (publicOnly) active = active.eq("isAvailable", true);
        return category ? active.eq("category", category) : active;
      })
    : publicOnly
      ? tools.withIndex("by_public_category", (q) => {
          const active = q.eq("isDeleted", false).eq("isAvailable", true);
          return category ? active.eq("category", category) : active;
        })
      : tools.withIndex("by_active_category", (q) => {
          const active = q.eq("isDeleted", false);
          return category ? active.eq("category", category) : active;
        });
  return results.paginate({ numItems, cursor });
}
function projectPublic({ _id, name, category }: Doc<"tools">) {
  return { _id, name, category };
}
export async function projectMember(
  ctx: QueryCtx,
  tool: Doc<"tools">,
  userId: Id<"users">,
) {
  const { description, condition, isAvailable, isDeleted, ownerId } = tool;
  const owner = await ctx.db.get("users", ownerId);
  return {
    ...projectPublic(tool),
    description,
    condition,
    isAvailable,
    isDeleted,
    owned: ownerId === userId,
    isTrustedLender: owner?.isTrustedLender ?? false,
  };
}
export const listPublic = query({
  args: filters,
  returns: paginationResultValidator(v.object(publicFields)),
  handler: async (ctx, args) => {
    const result = await activePage(ctx, args, true);
    return { ...result, page: result.page.map(projectPublic) };
  },
});
export const listAuthenticated = query({
  args: filters,
  returns: paginationResultValidator(v.object(memberFields)),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const result = await activePage(ctx, args);
    return {
      ...result,
      page: await Promise.all(
        result.page.map((tool) => projectMember(ctx, tool, user._id)),
      ),
    };
  },
});

import { mutation } from "./_generated/server";
import { ConvexError } from "convex/values";
import { pending, record } from "./lib/events";
const fields = {
  name: v.string(),
  description: v.string(),
  category,
  condition,
};
function clean(input: { name: string; description: string }) {
  const name = input.name.trim(),
    description = input.description.trim();
  if (
    name.length < 2 ||
    name.length > 80 ||
    !description ||
    description.length > 500 ||
    /@|https?:|www\.|\b\S+\.[a-z]{2,}\b|(?:\d[ .()+-]*){7}|[\r\n]/i.test(name)
  )
    throw new ConvexError(
      "Check the listing details and remove personal information.",
    );
  return { name, description };
}
export const create = mutation({
  args: fields,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const user = await requireVerified(ctx);
    return ctx.db.insert("tools", {
      ...args,
      ...clean(args),
      ownerId: user._id,
      isDeleted: false,
      isAvailable: true,
    });
  },
});
async function editable(ctx: QueryCtx, id: Id<"tools">, retiring = false) {
  const user = await requireUser(ctx),
    tool = await ctx.db.get(id);
  if (
    !tool ||
    tool.isDeleted ||
    (!tool.isAvailable && !(retiring && user.role === "admin")) ||
    (user._id !== tool.ownerId && user.role !== "admin")
  )
    throw new ConvexError("This listing cannot be changed.");
  return { tool, user };
}
export const update = mutation({
  args: { id: v.id("tools"), ...fields },
  returns: v.null(),
  handler: async (ctx, { id, ...args }) => {
    await editable(ctx, id);
    await ctx.db.patch(id, { ...args, ...clean(args) });
  },
});
export const remove = mutation({
  args: { id: v.id("tools") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { tool, user } = await editable(ctx, id, true);
    for (const loan of await pending(ctx, id))
      await record(
        ctx,
        loan,
        tool.name,
        user._id,
        "declined",
        "Listing retired",
      );
    await ctx.db.patch(id, { isDeleted: true, isAvailable: false });
  },
});
export const get = query({
  args: { id: v.id("tools") },
  returns: v.union(v.null(), v.object(memberFields)),
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx),
      tool = await ctx.db.get(id);
    return !tool || tool.isDeleted ? null : projectMember(ctx, tool, user._id);
  },
});
export const retired = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(v.object(memberFields)),
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    if (user.role !== "admin") throw new ConvexError("Admin access required");
    const page = await ctx.db
      .query("tools")
      .withIndex("by_active_category", (q) => q.eq("isDeleted", true))
      .paginate({
        ...paginationOpts,
        numItems: Math.min(50, paginationOpts.numItems),
      });
    return {
      ...page,
      page: await Promise.all(
        page.page.map((t) => projectMember(ctx, t, user._id)),
      ),
    };
  },
});

export const detail = query({
  args: { id: v.string(), member: v.boolean() },
  returns: v.union(v.null(), v.object(publicFields), v.object(memberFields)),
  handler: async (ctx, { id, member }) => {
    const key = ctx.db.normalizeId("tools", id);
    const tool = key ? await ctx.db.get(key) : null;
    if (!tool || tool.isDeleted) return null;
    if (!member) return tool.isAvailable ? projectPublic(tool) : null;
    return projectMember(ctx, tool, (await requireUser(ctx))._id);
  },
});
export const owned = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(v.object(memberFields)),
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const page = await ctx.db
      .query("tools")
      .withIndex("by_ownerId", (q) =>
        q.eq("ownerId", user._id).eq("isDeleted", false),
      )
      .paginate({
        ...paginationOpts,
        numItems: Math.min(50, paginationOpts.numItems),
      });
    return {
      ...page,
      page: await Promise.all(
        page.page.map((t) => projectMember(ctx, t, user._id)),
      ),
    };
  },
});
