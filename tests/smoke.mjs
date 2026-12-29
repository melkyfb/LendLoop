// Run against a development n8n instance and its local Mailpit only.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const { EVENT_SECRET } = process.env;
assert.ok(EVENT_SECRET, "Load the development .env file");
const event = JSON.parse(process.env.SMOKE_EVENT || "{}");
assert.ok(
  event.eventId &&
    event.loanId &&
    event.recipientEmail?.endsWith("@example.test"),
  "Use a queued test event with an @example.test address",
);
const inbox = async () => {
  const response = await fetch("http://127.0.0.1:8025/api/v1/messages");
  assert.ok(response.ok);
  const { messages } = await response.json();
  return messages.filter((m) =>
    m.To.some((r) => r.Address === event.recipientEmail),
  ).length;
};
const before = await inbox();
for (let step = 0; step < 2; step++) {
  const body = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", EVENT_SECRET)
    .update(timestamp + "." + body)
    .digest("hex");
  const response = await fetch(
    "http://127.0.0.1:5678/webhook/lendloop-events",
    {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "X-LendLoop-Timestamp": timestamp,
        "X-LendLoop-Signature": signature,
      },
    },
  );
  assert.ok(response.ok, "Webhook failed");
  assert.equal(
    await inbox(),
    before + 1,
    "Expected exactly one additional message",
  );
}
console.log("Duplicate delivery suppressed. Verify the sent outcome in Admin.");
