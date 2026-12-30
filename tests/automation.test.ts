import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { sign, verify } from "../convex/lib/signing";
const modules = import.meta.glob("../convex/**/*.ts");
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function headers(body: string, stamp = Math.floor(Date.now() / 1000)) {
  return new Headers({
    "X-LendLoop-Timestamp": String(stamp),
    "X-LendLoop-Signature": await sign(body, stamp, "callback"),
    "Content-Type": "application/json",
  });
}
test("authenticates exact bytes, direction and inclusive clock skew", async () => {
  const body = '{"x":1}',
    stamp = 1800000000,
    h = await headers(body, stamp);
  for (const offset of [-301, -300, 300, 301])
    expect(await verify(body, h, "callback", stamp + offset)).toBe(
      Math.abs(offset) <= 300,
    );
  expect(await verify(body + " ", h, "callback", stamp)).toBe(false);
  expect(await verify(body, h, "event", stamp)).toBe(false);
  h.set("X-LendLoop-Signature", "gg".repeat(32));
  expect(await verify(body, h, "callback", stamp)).toBe(false);
});
const profile = () =>
  Response.json({
    id: "borrower",
    primary_email_address_id: "main",
    email_addresses: [
      {
        id: "main",
        email_address: "b@example.test",
        verification: { status: "verified" },
      },
    ],
  });
async function fixture() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T23:59:59Z"));
  vi.stubEnv("CALLBACK_SECRET", "callback")
    .stubEnv("EVENT_SECRET", "event")
    .stubEnv("OVERDUE_TOKEN", "read")
    .stubEnv("CLERK_SECRET_KEY", "test")
    .stubEnv("N8N_WEBHOOK_URL", "https://example.test/webhook");
  const t = convexTest(schema, modules);
  const { loanId, eventId } = await t.run(async (ctx) => {
    const member = {
      displayName: "Test",
      role: "user",
      isTrustedLender: false,
    } as const;
    const ownerId = await ctx.db.insert("users", {
      ...member,
      clerkId: "owner",
    });
    const borrowerId = await ctx.db.insert("users", {
      ...member,
      clerkId: "borrower",
    });
    const toolId = await ctx.db.insert("tools", {
      ownerId,
      name: "Drill",
      category: "power_tools",
      condition: "good",
      description: "",
      isAvailable: false,
      isDeleted: false,
    });
    const loanId = await ctx.db.insert("loans", {
      ownerId,
      borrowerId,
      toolId,
      startDate: 0,
      endDate: 0,
      status: "approved",
      reminderCount: 0,
    });
    const eventId = await ctx.db.insert("loanEvents", {
      loanId,
      transition: "approved",
      actor: ownerId,
      time: Date.now(),
      toolName: "Drill",
    });
    await ctx.db.insert("deliveries", {
      loanId,
      eventId,
      key: eventId,
      recipientId: borrowerId,
      state: "queued",
      attempts: 0,
      time: Date.now(),
    });
    return { loanId, eventId };
  });
  const post = async (path: string, input: object) => {
    const body = JSON.stringify(input);
    return t.fetch("/api/" + path, {
      method: "POST",
      body,
      headers: await headers(body),
    });
  };
  const claim = {
    type: "claim",
    key: "reminder:" + loanId + ":2026-12-29",
    loanId,
  };
  return { t, post, claim, eventId };
}

test("overlapping runs and delayed receipts preserve the original claim", async () => {
  const { t, post, claim } = await fixture();
  const results = await Promise.all([
    post("claim", claim),
    post("claim", claim),
  ]);
  expect(
    (await Promise.all(results.map((r) => r.json()))).filter((r) => r.claimed),
  ).toHaveLength(1);
  const time = Date.now();
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(
    await t.run((ctx) => ctx.db.query("automationLogs").first()),
  ).toMatchObject({ code: "LEASE_EXPIRED" });
  const receipt = { ...claim, type: "reminder", status: "sent" };
  for (let i = 0; i < 2; i++)
    expect((await post("loans/reminder-status", receipt)).status).toBe(200);
  expect(
    (await post("loans/reminder-status", { ...receipt, status: "failed" }))
      .status,
  ).toBe(409);
  expect(await t.run((ctx) => ctx.db.get(claim.loanId))).toMatchObject({
    reminderCount: 1,
    lastReminderAt: time,
  });
});
test("scoped overdue read and recheck before send", async () => {
  const { t, post, claim } = await fixture();
  vi.stubGlobal("fetch", profile);
  expect((await t.fetch("/api/overdue-loans")).status).toBe(401);
  const page = await (
    await t.fetch("/api/overdue-loans", {
      headers: { Authorization: "Bearer read" },
    })
  ).json();
  expect(page.page).toEqual([
    {
      loanId: claim.loanId,
      recipientEmail: "b@example.test",
      dueDate: new Date(0).toISOString(),
      toolName: "Drill",
    },
  ]);
  await t.run((ctx) => ctx.db.patch(claim.loanId, { status: "returned" }));
  expect(await (await post("claim", claim)).json()).toEqual({ claimed: false });
  expect((await post("outcome", claim)).status).toBe(400);
  await expect(t.query(api.automation.logs, {})).rejects.toThrow();
});
test.each([true, false])(
  "bounded dispatch with verified email available=%s",
  async (available) => {
    const { t, eventId, claim } = await fixture();
    const attempts: RequestInit[] = [];
    vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
      if (url.includes("clerk.com"))
        return available ? profile() : Response.json({});
      attempts.push(opts);
      return new Response(null, { status: 503 });
    });
    await t.action(internal.automation.dispatch, { key: eventId });
    // Advance only to the next retry, so simulated time cannot overtake Web Crypto.
    for (const delay of [2000, 4000, 8000]) {
      await vi.advanceTimersByTimeAsync(delay + 5);
      await t.finishInProgressScheduledFunctions();
    }
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(attempts).toHaveLength(available ? 4 : 0);
    const stamps: number[] = [];
    for (const attempt of attempts) {
      const body = String(attempt.body),
        h = new Headers(attempt.headers);
      const stamp = Number(h.get("X-LendLoop-Timestamp"));
      stamps.push(stamp);
      expect(await verify(body, h, "event", stamp)).toBe(true);
      expect(JSON.parse(body)).toEqual({
        eventId,
        loanId: claim.loanId,
        status: "approved",
        recipientEmail: "b@example.test",
        toolName: "Drill",
        dueDate: new Date(0).toISOString(),
      });
    }
    if (available)
      expect(stamps.map((s) => s - stamps[0])).toEqual([0, 2, 6, 14]);
    expect(
      await t.run((ctx) => ctx.db.query("automationLogs").first()),
    ).toMatchObject({
      status: "failed",
      code: available ? "WEBHOOK_FAILED" : "EMAIL_UNAVAILABLE",
    });
    expect((await t.run((ctx) => ctx.db.get(claim.loanId)))?.status).toBe(
      "approved",
    );
  },
);
test("event review is final and error reports are allowlisted and idempotent", async () => {
  const { t, eventId, post, claim } = await fixture();
  expect(
    await (await post("claim", { ...claim, key: eventId })).json(),
  ).toEqual({ claimed: true });
  const outcome = { ...claim, key: eventId, type: "outcome", status: "review" };
  expect((await post("outcome", outcome)).status).toBe(200);
  expect((await post("outcome", { ...outcome, status: "sent" })).status).toBe(
    409,
  );
  const error = {
    type: "error",
    executionId: "42",
    node: "Notify",
    code: "WORKFLOW_FAILED",
  };
  expect((await post("error", { ...error, node: "secret" })).status).toBe(400);
  for (let i = 0; i < 2; i++)
    expect((await post("error", error)).status).toBe(200);
  expect((await post("error", { ...error, node: "Remind" })).status).toBe(409);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(
    await t.run((ctx) => ctx.db.query("automationLogs").collect()),
  ).toHaveLength(2);
});
test("explicit review supersedes automatic expiry", async () => {
  const { t, claim, post } = await fixture();
  await post("claim", claim);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const receipt = { ...claim, type: "reminder", status: "review" };
  for (let i = 0; i < 2; i++)
    expect((await post("loans/reminder-status", receipt)).status).toBe(200);
  expect(
    (await post("loans/reminder-status", { ...receipt, status: "sent" }))
      .status,
  ).toBe(409);
});
test("watchdog recovers a crashed action only while still queued", async () => {
  const { t, eventId } = await fixture();
  const key = eventId;
  const send = vi.fn(async (url: string) =>
    url.includes("clerk.com") ? profile() : new Response(null, { status: 400 }),
  );
  vi.stubGlobal("fetch", send);
  await t.mutation(internal.automation.begin, { key });
  // Expire only the crashed attempt. Let the retry finish its async work
  // before advancing the clock to its own watchdog deadline.
  vi.advanceTimersByTime(60_000);
  await t.finishInProgressScheduledFunctions();
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2_000);
  await t.finishInProgressScheduledFunctions();
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).toHaveBeenCalledTimes(2);
  expect(
    await t.run((ctx) => ctx.db.query("deliveries").first()),
  ).toMatchObject({ state: "failed", attempts: 2 });
});
test("watchdog never redelivers claimed mail", async () => {
  const { t, eventId, post, claim } = await fixture();
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await t.mutation(internal.automation.begin, { key: eventId });
  await post("claim", { ...claim, key: eventId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).not.toHaveBeenCalled();
  expect(
    await t.run((ctx) => ctx.db.query("deliveries").first()),
  ).toMatchObject({ state: "review", attempts: 1 });
});
test("a deleted Clerk borrower does not block other overdue loans", async () => {
  const { t, claim } = await fixture();
  await t.run(async (ctx) => {
    const { ownerId, toolId } = (await ctx.db.get(claim.loanId))!;
    const borrowerId = await ctx.db.insert("users", {
      clerkId: "deleted",
      displayName: "Former member",
      isTrustedLender: false,
      role: "user",
    });
    await ctx.db.insert("loans", {
      ownerId,
      toolId,
      borrowerId,
      startDate: 0,
      endDate: 0,
      status: "approved",
      reminderCount: 0,
    });
  });
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/deleted") ? new Response(null, { status: 404 }) : profile(),
  );
  const response = await t.fetch("/api/overdue-loans", {
    headers: { Authorization: "Bearer read" },
  });
  expect(response.status).toBe(200);
  expect((await response.json()).page).toMatchObject([
    { loanId: claim.loanId },
  ]);
});

test("the n8n worker and Convex agree on signatures, claims and delivery receipts", async () => {
  const { t, claim, eventId } = await fixture();
  const { createRequire } = await import("node:module");
  const send = vi.fn(async () => ({ accepted: ["b@example.test"] }));
  const worker = createRequire(import.meta.url)("../n8n/lendloop.cjs").create(
    { ...process.env, CONVEX_SITE_URL: "https://worker.test" },
    {
      send,
      sleep: async () => {},
      fetch: (url: string, init: RequestInit) =>
        t.fetch(url.replace("https://worker.test", ""), init),
    },
  );
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("https://api.clerk.com")) return profile();
    const delivery = {
      raw: init.body,
      headers: Object.fromEntries(new Headers(init.headers)),
    };
    await worker.notify(delivery);
    await worker.notify(delivery);
    return Response.json({ ok: true });
  });
  await t.action(internal.automation.dispatch, { key: eventId });
  await worker.remind("2026-12-29");
  await worker.remind("2026-12-29");
  expect(send).toHaveBeenCalledTimes(2);
  const loan = await t.run((ctx) => ctx.db.get(claim.loanId));
  expect(loan?.reminderCount).toBe(1);
  expect(
    (await t.run((ctx) => ctx.db.query("automationLogs").collect())).map(
      (l) => l.status,
    ),
  ).toEqual(["sent", "sent"]);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
});

test("stale queued events recover even if dispatch never begins", async () => {
  const { t, eventId } = await fixture();
  expect(await t.mutation(internal.automation.recoverQueue, {})).toBe(0);
  vi.setSystemTime(Date.now() + 6 * 60000);
  expect(await t.mutation(internal.automation.recoverQueue, {})).toBe(1);
  expect(await t.mutation(internal.automation.recoverQueue, {})).toBe(0);
  vi.stubEnv("N8N_WEBHOOK_URL", "");
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const d = await t.run((ctx) =>
    ctx.db
      .query("deliveries")
      .withIndex("by_key", (q) => q.eq("key", eventId))
      .unique(),
  );
  expect(d?.state).toBe("failed");
});
