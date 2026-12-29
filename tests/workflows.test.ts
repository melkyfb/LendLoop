import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test, vi } from "vitest";

const read = (name: string) =>
  JSON.parse(readFileSync("n8n/workflows/lendloop-" + name + ".json", "utf8"));
const env = {
  CONVEX_SITE_URL: "https://demo.convex.site",
  EVENT_SECRET: "input",
  CALLBACK_SECRET: "output",
  OVERDUE_TOKEN: "read",
};
const event = {
  eventId: "e1",
  loanId: "l1",
  toolName: "Hammer",
  status: "pending",
  recipientEmail: "user@example.org",
  dueDate: "2026-01-01T00:00:00.000Z",
};
const sign = (body: string, t: string, key: string) =>
  createHmac("sha256", key)
    .update(t + "." + body)
    .digest("hex");
function envelope(raw = JSON.stringify(event), age = 0) {
  const t = String(Math.floor(Date.now() / 1000) - age);
  return {
    raw,
    headers: {
      "x-lendloop-timestamp": t,
      "x-lendloop-signature": sign(raw, t, env.EVENT_SECRET),
    },
  };
}
function setup() {
  const fetch = vi.fn(async (url: string, options: RequestInit) =>
    Response.json({ claimed: Boolean(url && options) }),
  );
  const send = vi.fn(async () => ({ accepted: [event.recipientEmail] }));
  const sleep = vi.fn(async (seconds: number) => {
    expect(seconds).toBeGreaterThan(0);
  });
  const flows = createRequire(import.meta.url)("../n8n/lendloop.cjs").create(
    env,
    { fetch, send, sleep },
  );
  return { fetch, send, sleep, flows };
}
test("UTC triggers reach code and route failures to one handler without saving bodies", () => {
  const handler = read("error-handler");
  expect(handler.nodes[0].type).toBe("n8n-nodes-base.errorTrigger");
  for (const name of [
    "overdue-reminders",
    "request-notification",
    "error-handler",
  ]) {
    const graph = read(name);
    const [start, end] = graph.nodes;
    expect(graph.connections[start.name].main[0][0].node).toBe(end.name);
    expect(graph.settings.saveDataErrorExecution).toBe("none");
    expect(graph.settings.saveDataSuccessExecution).toBe("none");
    if (name !== "error-handler")
      expect(graph.settings.errorWorkflow).toBe(handler.id);
    if (name === "overdue-reminders") {
      expect(graph.settings.timezone).toBe("UTC");
      expect(start.parameters.rule.interval[0].expression).toBe("0 9 * * *");
    }
    if (name === "request-notification")
      expect(start.parameters.options.rawBody).toBe(true);
  }
});
test("invalid, malformed and expired events cannot claim", async () => {
  const { flows, fetch } = setup();
  for (const request of [
    envelope("{"),
    envelope(undefined, 301),
    envelope(undefined, -301),
    { ...envelope(), raw: JSON.stringify(event) + " " },
    envelope(
      JSON.stringify({ ...event, recipientEmail: "a@b.co,evil@example.org" }),
    ),
  ]) {
    await expect(flows.notify(request)).rejects.toThrow();
  }
  expect(fetch).not.toHaveBeenCalled();
});
test("duplicate claims skip mail and independent callback retries sign exact JSON", async () => {
  const { flows, send, fetch, sleep } = setup();
  fetch
    .mockResolvedValueOnce(Response.json({ claimed: true }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ claimed: false }));
  await flows.notify(envelope());
  await flows.notify(envelope());
  expect(send).toHaveBeenCalledTimes(1);
  expect(sleep.mock.calls.flat()).toEqual([2, 4, 8]);
  for (const [url, opt] of fetch.mock.calls.slice(1, 5)) {
    expect(url).toBe(env.CONVEX_SITE_URL + "/api/outcome");
    const headers = new Headers(opt.headers);
    expect(headers.get("X-LendLoop-Signature")).toBe(
      sign(
        String(opt.body),
        headers.get("X-LendLoop-Timestamp")!,
        env.CALLBACK_SECRET,
      ),
    );
    expect(JSON.parse(String(opt.body))).toEqual({
      type: "outcome",
      loanId: "l1",
      key: "e1",
      status: "sent",
    });
  }
});
test("uncertain SMTP acceptance is submitted for review without resend", async () => {
  const { flows, fetch, send } = setup();
  send.mockRejectedValueOnce({ code: "ETIMEDOUT", command: "DATA" });
  await flows.notify(envelope());
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[1][1].body)).status).toBe("review");
});
test("explicit transient SMTP rejection exhausts three retries", async () => {
  const { flows, fetch, send, sleep } = setup();
  send.mockRejectedValue({ responseCode: 450 });
  await flows.notify(envelope());
  expect(send).toHaveBeenCalledTimes(4);
  expect(sleep.mock.calls.flat()).toEqual([2, 4, 8]);
  expect(JSON.parse(String(fetch.mock.calls[1][1].body)).status).toBe("failed");
});
test("reminders paginate with scoped bearer and original run date", async () => {
  const { flows, fetch } = setup();
  fetch
    .mockResolvedValueOnce(
      Response.json({ page: [], isDone: false, continueCursor: "a+" }),
    )
    .mockResolvedValueOnce(Response.json({ page: [event], isDone: true }));
  await flows.remind("2026-01-02");
  expect(fetch.mock.calls[1][0]).toBe(
    env.CONVEX_SITE_URL + "/api/overdue-loans?cursor=a%2B",
  );
  expect(new Headers(fetch.mock.calls[1][1].headers).get("authorization")).toBe(
    "Bearer read",
  );
  expect(fetch.mock.calls[3][0]).toBe(
    env.CONVEX_SITE_URL + "/api/loans/reminder-status",
  );
  expect(JSON.parse(String(fetch.mock.calls[3][1].body))).toEqual({
    type: "reminder",
    loanId: "l1",
    key: "reminder:l1:2026-01-02",
    status: "sent",
  });
});
test("handler discards user data and arbitrary node names", async () => {
  const { flows, fetch } = setup();
  await flows.error({
    execution: {
      id: "12",
      lastNodeExecuted: event.recipientEmail,
      error: event,
    },
  });
  expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({
    type: "error",
    node: "Unknown",
    executionId: "12",
    code: "WORKFLOW_FAILED",
  });
});
