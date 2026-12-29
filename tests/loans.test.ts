import { convexTest } from "convex-test";
import { test, expect, vi, afterEach } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
const modules = import.meta.glob("../convex/**/*.ts");
afterEach(() => vi.useRealTimers());
const fields = {
  name: "Drill",
  category: "power_tools",
  description: "Bits included",
  condition: "new",
} as const;
async function setup() {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  for (const clerkId of ["a", "b", "c", "admin"])
    await t.mutation(internal.users.upsert, {
      clerkId,
      displayName: "Name " + clerkId,
    });
  await t.mutation(internal.users.bootstrapAdmin, { clerkId: "admin" });
  const [owner, b, c, admin] = ["a", "b", "c", "admin"].map((subject) =>
    t.withIdentity({ subject, emailVerified: true }),
  );
  const toolId = await owner.mutation(api.tools.create, fields);
  const startDate = Math.floor(Date.now() / 86400000) * 86400000;
  return {
    t,
    owner,
    b,
    c,
    admin,
    toolId,
    dates: { toolId, startDate, endDate: startDate },
  };
}
test("approval is exclusive and only an owner can confirm return", async () => {
  const { t, owner, b, c, admin, toolId, dates } = await setup();
  await expect(owner.mutation(api.loans.request, dates)).rejects.toThrow();
  await expect(
    c.mutation(api.loans.request, {
      ...dates,
      endDate: dates.startDate - 86400000,
    }),
  ).rejects.toThrow();
  const id = await b.mutation(api.loans.request, dates);
  await expect(b.mutation(api.loans.request, dates)).rejects.toThrow();
  const second = await c.mutation(api.loans.request, dates);
  await expect(admin.mutation(api.loans.approve, { id })).rejects.toThrow();
  const results = await Promise.allSettled(
    [id, second].map((id) => owner.mutation(api.loans.approve, { id })),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const paginationOpts = { cursor: null, numItems: 20 };
  const loans = (await admin.query(api.loans.listAll, { paginationOpts })).page;
  expect(JSON.stringify(loans)).not.toContain("Name ");
  expect(loans.map((l) => l.status).sort()).toEqual(["approved", "declined"]);
  await expect(
    owner.mutation(api.tools.remove, { id: toolId }),
  ).rejects.toThrow();
  const win = loans.find((l) => l.status === "approved")!._id;
  await owner.mutation(api.loans.markReturned, { id: win });
  await expect(
    owner.mutation(api.loans.markReturned, { id: win }),
  ).rejects.toThrow();
  expect((await b.query(api.tools.get, { id: toolId }))?.isAvailable).toBe(
    true,
  );
  expect(
    await t.run((ctx) => ctx.db.query("deliveries").collect()),
  ).toHaveLength(5);
});
test("listing permissions and soft deletion preserve history", async () => {
  const { owner, b, admin, toolId, dates } = await setup();
  await expect(
    b.mutation(api.tools.update, { ...fields, id: toolId }),
  ).rejects.toThrow();
  await expect(
    b.mutation(api.tools.create, { ...fields, name: "info@address.com" }),
  ).rejects.toThrow();
  await b.mutation(api.loans.request, dates);
  await admin.mutation(api.tools.remove, { id: toolId });
  expect(await owner.query(api.tools.get, { id: toolId })).toBeNull();
  const result = await b.query(api.loans.mine, {
    direction: "outgoing",
    paginationOpts: { cursor: null, numItems: 10 },
  });
  expect(result.page[0].status).toBe("declined");
});
test("the 26th pending request is blocked until old requests expire", async () => {
  const { t, toolId, dates } = await setup();
  for (let index = 0; index < 26; index++) {
    const subject = "guest" + index;
    await t.mutation(internal.users.upsert, {
      clerkId: subject,
      displayName: "Member",
    });
    const result = t
      .withIdentity({ subject, emailVerified: true })
      .mutation(api.loans.request, dates);
    if (index === 25) await expect(result).rejects.toThrow(/too many/);
    else await result;
  }
  vi.setSystemTime(Date.now() + 86400000);
  const tomorrow = dates.startDate + 86400000;
  await t
    .withIdentity({ subject: "guest0", emailVerified: true })
    .mutation(api.loans.request, {
      toolId,
      startDate: tomorrow,
      endDate: tomorrow,
    });
  const loans = await t.run((ctx) => ctx.db.query("loans").collect());
  expect(loans.filter((l) => l.status === "declined")).toHaveLength(25);
});
test("verified accounts lose borrowing privileges if the current token is unverified", async () => {
  const { t, dates } = await setup();
  const stale = t.withIdentity({ subject: "c", emailVerified: false });
  await expect(stale.mutation(api.tools.create, fields)).rejects.toThrow(
    /verified/,
  );
  await expect(stale.mutation(api.loans.request, dates)).rejects.toThrow(
    /verified/,
  );
});

test("only admins can retire a borrowed listing and a return never republishes it", async () => {
  const { t, owner, b, c, admin, toolId, dates } = await setup();
  const id = await b.mutation(api.loans.request, dates);
  await owner.mutation(api.loans.approve, { id });
  for (const actor of [c, owner])
    await expect(
      actor.mutation(api.tools.remove, { id: toolId }),
    ).rejects.toThrow();
  await admin.mutation(api.tools.remove, { id: toolId });
  await expect(
    admin.mutation(api.loans.markReturned, { id }),
  ).rejects.toThrow();
  await owner.mutation(api.loans.markReturned, { id });
  expect(await t.run((ctx) => ctx.db.get(toolId))).toMatchObject({
    isAvailable: false,
    isDeleted: true,
  });
  const { page } = await b.query(api.loans.mine, {
    direction: "outgoing",
    paginationOpts: { numItems: 5, cursor: null },
  });
  expect(page[0].events.map((e) => e.transition)).toEqual([
    "pending",
    "approved",
    "returned",
  ]);
});

test("a forged admin role cannot retire another member's listing or decline its loan", async () => {
  const { t, b, toolId, dates } = await setup();
  const loan = await b.mutation(api.loans.request, dates);
  const forged = t.withIdentity({
    subject: "b",
    emailVerified: true,
    role: "admin",
  });
  const args = { id: toolId, role: "admin" };
  await expect(b.mutation(api.tools.remove, args)).rejects.toThrow();
  await expect(
    forged.mutation(api.tools.remove, { id: toolId }),
  ).rejects.toThrow();
  expect((await t.run((ctx) => ctx.db.get(loan)))?.status).toBe("pending");
  expect(await b.query(api.tools.get, { id: toolId })).toMatchObject({
    isAvailable: true,
  });
});
