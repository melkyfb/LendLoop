import { convexTest } from "convex-test";
import { test, expect, vi, afterEach } from "vitest";
import schema from "../convex/schema";
import { internal } from "../convex/_generated/api";
const modules = import.meta.glob("../convex/**/*.ts");
const subjects = { owner: "o", borrower: "b", secondBorrower: "c", admin: "a" };
afterEach(() => {
  vi.unstubAllEnvs();
});
test("fixtures require an explicit development setting and cannot replace existing accounts", async () => {
  const t = convexTest(schema, modules);
  vi.stubEnv("LENDLOOP_FIXTURES", "");
  await expect(t.mutation(internal.fixtures.seed, subjects)).rejects.toThrow(
    "disabled",
  );
  vi.stubEnv("LENDLOOP_FIXTURES", "development");
  await t.mutation(internal.users.upsert, {
    clerkId: "other",
    displayName: "Other",
  });
  await expect(
    t.mutation(internal.fixtures.seed, { ...subjects, admin: "other" }),
  ).rejects.toThrow("unused");
  await t.mutation(internal.fixtures.seed, subjects);
  const loan = await t.run((ctx) => ctx.db.query("loans").unique());
  expect(loan?.status).toEqual("approved");
  expect(loan?.endDate).toBeLessThan(Date.now() - 86400000);
  await expect(
    t.mutation(internal.fixtures.reset, { ...subjects, admin: "other" }),
  ).rejects.toThrow("mismatch");
  await t.mutation(internal.fixtures.reset, subjects);
  expect((await t.run((ctx) => ctx.db.query("users").unique()))?.clerkId).toBe(
    "other",
  );
  for (const table of ["loanEvents", "tools", "loans"] as const)
    expect(await t.run((ctx) => ctx.db.query(table).first())).toBeNull();
});
