import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
const modules = import.meta.glob("../convex/**/*.ts");
const filters = {
  paginationOpts: { numItems: 10, cursor: null },
  search: "drill",
  category: "power_tools" as const,
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("public search drops retired matches while hiding borrowed inventory and hiding private fields", async () => {
  const t = convexTest(schema, modules);
  const [kept, deleted] = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      clerkId: "owner",
      role: "user",
      displayName: "Owner",
      isTrustedLender: true,
    });
    const fields = {
      ownerId,
      name: "Cordless drill",
      category: "power_tools",
      condition: "good",
      description: "Private",
      isAvailable: true,
      isDeleted: false,
    } as const;
    await ctx.db.insert("tools", { ...fields, category: "other" });
    await ctx.db.insert("tools", { ...fields, name: "Saw" });
    return [
      await ctx.db.insert("tools", fields),
      await ctx.db.insert("tools", fields),
    ];
  });
  expect((await t.query(api.tools.listPublic, filters)).page).toHaveLength(2);
  await t.run((ctx) => ctx.db.patch(deleted, { isDeleted: true }));
  const guest = await t.query(api.tools.listPublic, filters);
  expect(guest.page).toEqual([
    { _id: kept, category: "power_tools", name: "Cordless drill" },
  ]);
  await t.run((ctx) => ctx.db.patch(kept, { isAvailable: false }));
  expect((await t.query(api.tools.listPublic, filters)).page).toEqual([]);
  expect(
    await t.query(api.tools.detail, { id: kept, member: false }),
  ).toBeNull();
  const first = await t.query(api.tools.listPublic, {
    paginationOpts: { cursor: null, numItems: 1 },
  });
  const next = await t.query(api.tools.listPublic, {
    paginationOpts: { cursor: first.continueCursor, numItems: 1 },
  });
  expect([...first.page, ...next.page].map((t) => t.name).sort()).toEqual([
    "Cordless drill",
    "Saw",
  ]);
  expect([...first.page, ...next.page].map((t) => t._id)).not.toContain(kept);
  await expect(t.query(api.tools.listAuthenticated, filters)).rejects.toThrow();
  const owner = t.withIdentity({ subject: "owner" });
  expect(
    (await owner.query(api.tools.listAuthenticated, filters)).page,
  ).toEqual([
    {
      ...guest.page[0],
      condition: "good",
      description: "Private",
      owned: true,
      isAvailable: false,
      isTrustedLender: true,
      isDeleted: false,
    },
  ]);
  expect(
    (
      await t.query(api.tools.listPublic, {
        paginationOpts: filters.paginationOpts,
      })
    ).page,
  ).toHaveLength(2);
});
test("sync requires a verified primary address, preserves privileges and keeps trust separate from administration", async () => {
  const t = convexTest(schema, modules);
  vi.stubEnv("CLERK_SECRET_KEY", "test-key");
  let verified = false;
  vi.stubGlobal("fetch", async () =>
    Response.json({
      id: "owner",
      first_name: "Owner",
      primary_email_address_id: "main",
      email_addresses: [
        {
          id: "main",
          email_address: "example@example.test",
          verification: { status: verified ? "verified" : "unverified" },
        },
      ],
    }),
  );
  const owner = t.withIdentity({ subject: "owner" });
  await expect(owner.action(api.users.sync, {})).rejects.toThrow(/verified/);
  verified = true;
  const id = await owner.action(api.users.sync, {});
  expect(await owner.query(api.users.me, {})).toEqual({
    _id: id,
    displayName: "Owner",
    role: "user",
    isTrustedLender: false,
  });
  await t.mutation(internal.users.bootstrapAdmin, { clerkId: "owner" });
  expect(await owner.action(api.users.sync, {})).toBe(id);
  const userId = await t.mutation(internal.users.upsert, {
    clerkId: "neighbor",
    displayName: "Neighbor",
  });
  await owner.mutation(api.users.setTrustedLender, { userId, value: true });
  const neighbor = t.withIdentity({ subject: "neighbor" });
  expect((await neighbor.query(api.users.me, {}))?.isTrustedLender).toBe(true);
  await expect(
    neighbor.mutation(api.users.setTrustedLender, { userId: id, value: true }),
  ).rejects.toThrow(/Admin/);
  await expect(
    neighbor.query(api.users.list, { paginationOpts: filters.paginationOpts }),
  ).rejects.toThrow(/Admin/);
  const list = await owner.query(api.users.list, {
    paginationOpts: filters.paginationOpts,
  });
  expect(list.page).toHaveLength(2);
  expect(Object.keys(list.page[0]).sort()).toEqual(["_id", "isTrustedLender"]);
});

test("detail projections and owner listings enforce the same catalog boundary", async () => {
  const t = convexTest(schema, modules);
  const ownerId = await t.mutation(internal.users.upsert, {
    clerkId: "owner",
    displayName: "Owner",
  });
  const id = await t.run((ctx) =>
    ctx.db.insert("tools", {
      ownerId,
      name: "Saw",
      description: "Case included",
      category: "other",
      condition: "new",
      isAvailable: true,
      isDeleted: false,
    }),
  );
  expect(await t.query(api.tools.detail, { id, member: false })).toEqual({
    _id: id,
    name: "Saw",
    category: "other",
  });
  await expect(
    t.query(api.tools.detail, { id, member: true }),
  ).rejects.toThrow();
  expect(
    await t.query(api.tools.detail, { id: "bad", member: false }),
  ).toBeNull();
  const owner = t.withIdentity({ subject: "owner" });
  expect(
    (
      await owner.query(api.tools.owned, {
        paginationOpts: filters.paginationOpts,
      })
    ).page[0].owned,
  ).toBe(true);
  await owner.mutation(api.tools.remove, { id });
  expect(await t.query(api.tools.detail, { id, member: false })).toBeNull();
});

test.each(["banned", "locked"])(
  "a %s Clerk account cannot sync a verified profile",
  async (flag) => {
    const t = convexTest(schema, modules);
    vi.stubEnv("CLERK_SECRET_KEY", "test-key");
    vi.stubGlobal("fetch", async () =>
      Response.json({
        id: "disabled",
        [flag]: true,
        primary_email_address_id: "primary",
        email_addresses: [
          {
            id: "primary",
            email_address: "disabled@example.test",
            verification: { status: "verified" },
          },
        ],
      }),
    );
    const caller = t.withIdentity({ subject: "disabled", emailVerified: true });
    await expect(caller.action(api.users.sync, {})).rejects.toThrow(/verified/);
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toEqual([]);
  },
);
