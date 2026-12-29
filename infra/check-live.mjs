// Local, disposable Clerk development instance only. Never print a token or email.
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import assert from "node:assert/strict";
const { createClerkClient } = createRequire(
  import.meta.resolve("@clerk/nextjs"),
)("@clerk/backend");
const secretKey = process.env.CLERK_SECRET_KEY;
assert(
  secretKey?.startsWith("sk_test_") &&
    process.env.CONVEX_SELF_HOSTED_URL === "http://127.0.0.1:3210",
);
const clerk = createClerkClient({
  secretKey,
  publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
});
const sessions = [];
async function login(name) {
  const emailAddress = [
    "lendloop-" + name.toLowerCase() + "+clerk_test@example.com",
  ];
  let user = (await clerk.users.getUserList({ emailAddress })).data[0];
  if (!user)
    user = await clerk.users.createUser({
      firstName: name,
      lastName: "Fixture",
      emailAddress,
      password: randomBytes(32).toString("base64url") + "Aa1!",
    });
  const session = await clerk.sessions.createSession({ userId: user.id });
  sessions.push(session.id);
  const { jwt } = await clerk.sessions.getToken(session.id, "convex");
  const claims = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url"));
  assert(
    claims.iss === process.env.CLERK_JWT_ISSUER_DOMAIN &&
      claims.aud === "convex" &&
      claims.email_verified === true,
  );
  const client = new ConvexHttpClient(process.env.CONVEX_SELF_HOSTED_URL, {
    logger: false,
  });
  client.setAuth(jwt);
  await client.action(api.users.sync, {});
  assert((await client.query(api.users.me, {})).role === "user");
  return client;
}
let stage = "login";
try {
  const owner = await login("Owner"),
    borrower = await login("Borrower");
  console.log("Two verified Clerk sessions synchronized.");
  stage = "listing";
  const toolId = await owner.mutation(api.tools.create, {
    name: "Demo drill",
    category: "power_tools",
    condition: "good",
    description: "Local integration check",
  });
  stage = "loan";
  const startDate = Math.floor(Date.now() / 86400000) * 86400000;
  const id = await borrower.mutation(api.loans.request, {
    toolId,
    startDate,
    endDate: startDate,
  });
  await owner.mutation(api.loans.approve, { id });
  const guest = new ConvexHttpClient(process.env.CONVEX_SELF_HOSTED_URL, {
    logger: false,
  });
  assert.equal(
    await guest.query(api.tools.detail, { id: toolId, member: false }),
    null,
  );
  await owner.mutation(api.loans.markReturned, { id });
  assert(await guest.query(api.tools.detail, { id: toolId, member: false }));
  await owner.mutation(api.tools.remove, { id: toolId });
  console.log(
    "Request, approval, public visibility, return and retirement passed.",
  );
} catch (e) {
  console.error(
    "Failed stage:",
    stage,
    e.status ?? "",
    e.errors?.map((x) => x.code) ??
      String(e.message)
        .replace(/(user_|sess_|sk_test_|eyJ)[\w.-]+/g, "[private]")
        .slice(-350),
  );
  process.exitCode = 1;
} finally {
  await Promise.all(sessions.map((id) => clerk.sessions.revokeSession(id)));
}
