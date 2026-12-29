/* eslint-disable @typescript-eslint/no-require-imports -- n8n loads allowlisted CommonJS modules. */
const { createHmac, timingSafeEqual } = require("node:crypto");
const delays = [2, 4, 8];
const now = () => String(Math.floor(Date.now() / 1000));
const digest = (raw, time, key) =>
  createHmac("sha256", key)
    .update(time + "." + raw)
    .digest();
const wait = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

function validate(item) {
  if (
    !item ||
    !/^[a-zA-Z0-9_-]+$/.test(item.loanId) ||
    typeof item.loanId !== "string" ||
    typeof item.toolName !== "string" ||
    !item.toolName.trim() ||
    item.toolName.length > 80 ||
    typeof item.recipientEmail !== "string" ||
    !/^[^\s<>,;:"@]+@[^\s<>,;:"@]+\.[^\s<>,;:"@]+$/.test(item.recipientEmail) ||
    typeof item.dueDate !== "string" ||
    !Number.isFinite(Date.parse(item.dueDate)) ||
    new Date(item.dueDate).toISOString() !== item.dueDate
  )
    throw Error("Invalid message");
}

function verify({ raw, headers }, key) {
  const time = headers["x-lendloop-timestamp"],
    signature = headers["x-lendloop-signature"];
  if (
    !/^\d{10}$/.test(time) ||
    Math.abs(Number(now()) - Number(time)) > 300 ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(Buffer.from(signature, "hex"), digest(raw, time, key))
  )
    throw Error("Invalid signature");
  let item;
  try {
    item = JSON.parse(raw);
  } catch {
    throw Error("Invalid JSON");
  }
  validate(item);
  if (
    Object.keys(item).length !== 6 ||
    typeof item.eventId !== "string" ||
    !item.eventId ||
    item.eventId.startsWith("reminder:") ||
    !["pending", "approved", "declined", "returned"].includes(item.status)
  )
    throw Error("Invalid event");
  return item;
}

function smtp(message) {
  return require("nodemailer")
    .createTransport({
      host: "mailpit",
      port: 1025,
      ignoreTLS: true,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    })
    .sendMail(message);
}

// The n8n runner freezes built-in prototypes. Undici mutates Error.name
// when idle sockets close, so use Node's non-pooled HTTP transport here.
function transport(url, { method, headers, body }) {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.origin !== "http://backend:3211")
    throw Error("Invalid Convex origin");
  const http =
    target.protocol === "https:" ? require("node:https") : require("node:http");
  return new Promise((resolve, reject) => {
    const req = http.request(
      target,
      { method, headers, agent: false },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > 1024 * 1024) res.destroy(new Error("Oversize response"));
          else chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            json: async () =>
              JSON.parse(Buffer.concat(chunks).toString("utf8")),
          }),
        );
      },
    );
    const timer = setTimeout(
      () => req.destroy(new Error("Request timed out")),
      10000,
    );
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end(body);
  });
}
exports.create = function create(
  env,
  { fetch = transport, send = smtp, sleep = wait } = {},
) {
  const origin = env.CONVEX_SITE_URL;
  const secrets = [env.CALLBACK_SECRET, env.EVENT_SECRET, env.OVERDUE_TOKEN];
  if (!origin || !secrets.every(Boolean) || new Set(secrets).size !== 3)
    throw Error("Missing or reused credentials");
  async function request(route, data) {
    for (let attempt = 0; ; attempt++) {
      const body = data && JSON.stringify(data),
        time = now();
      const headers = data
        ? {
            "Content-Type": "application/json",
            "X-LendLoop-Timestamp": time,
            "X-LendLoop-Signature": digest(
              body,
              time,
              env.CALLBACK_SECRET,
            ).toString("hex"),
          }
        : { Authorization: "Bearer " + env.OVERDUE_TOKEN };
      let response;
      try {
        response = await fetch(origin + "/api/" + route, {
          method: data ? "POST" : "GET",
          redirect: "error",
          headers,
          body,
        });
      } catch {
        /* Network errors can be retried with the same key. */
      }
      if (response?.ok) {
        if (route === "claim" || !data) {
          try {
            return await response.json();
          } catch {
            throw Error("Invalid response");
          }
        }
        return;
      }
      if (
        attempt >= delays.length ||
        (response && response.status !== 429 && response.status < 500)
      )
        throw Error("Convex request failed");
      await sleep(delays[attempt]);
    }
  }

  async function mail(item, label) {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await send({
          from: "LendLoop <notifications@lendloop.invalid>",
          to: { address: item.recipientEmail, name: "" },
          subject: "LendLoop | " + label,
          text:
            item.toolName +
            "\nLoan status: " +
            label +
            "\nDue: " +
            item.dueDate.slice(0, 10) +
            " UTC",
        });
        return result.accepted?.length === 1 ? "sent" : "review";
      } catch (error) {
        // Never retry if DATA may already have been accepted.
        const preflight =
          error?.command === "CONN" || error?.code === "ECONNREFUSED";
        if (!preflight && !(error?.responseCode >= 400)) return "review";
        if (attempt >= delays.length || error?.responseCode >= 500)
          return "failed";
        await sleep(delays[attempt]);
      }
    }
  }
  async function deliver(item, key, reminder) {
    const loanId = item.loanId;
    const claim = await request("claim", { type: "claim", key, loanId });
    if (claim?.claimed === false) return;
    if (claim?.claimed !== true) throw Error("Invalid claim");
    const status = await mail(item, reminder ? "overdue" : item.status);
    await request(reminder ? "loans/reminder-status" : "outcome", {
      type: reminder ? "reminder" : "outcome",
      key,
      loanId,
      status,
    });
  }

  return {
    async notify(input) {
      const event = verify(input, env.EVENT_SECRET);
      await deliver(event, event.eventId, false);
    },
    async remind(day) {
      let cursor = "",
        failure = false;
      for (;;) {
        const result = await request(
          "overdue-loans" +
            (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
        );
        for (const item of result.page) {
          try {
            validate(item);
            await deliver(item, "reminder:" + item.loanId + ":" + day, true);
          } catch {
            failure = true;
          }
        }
        if (result.isDone) break;
        if (!result.continueCursor || result.continueCursor === cursor)
          throw Error("Invalid cursor");
        cursor = result.continueCursor;
      }
      if (failure) throw Error("Reminder processing failed");
    },
    async error({ execution }) {
      const name = execution?.lastNodeExecuted;
      const executionId = String(execution?.id ?? "unknown");
      await request("error", {
        type: "error",
        executionId: /^[a-zA-Z0-9_-]{1,80}$/.test(executionId)
          ? executionId
          : "unknown",
        node: ["Notify", "Remind"].includes(name) ? name : "Unknown",
        code: "WORKFLOW_FAILED",
      });
    },
  };
};
