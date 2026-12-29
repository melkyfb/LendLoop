// Provision isolated local review fixtures once. No email leaves the Mailpit network.
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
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
const file = ".local/fixtures.json";
if (existsSync(file)) throw Error("Local fixture mapping already exists");
const users = {};
for (const role of ["owner", "borrower", "secondBorrower", "admin"]) {
  const user = await clerk.users.createUser({
    firstName: role,
    lastName: "Local",
    emailAddress: [
      "local-" +
        role.toLowerCase() +
        "-" +
        randomBytes(8).toString("hex") +
        "+clerk_test@example.com",
    ],
    password: randomBytes(32).toString("base64url") + "Aa1!",
  });
  users[role] = user.id;
}
writeFileSync(file, JSON.stringify(users), { mode: 0o600, flag: "wx" });
const cli = (...args) =>
  execFileSync(
    "node_modules/.bin/convex",
    [...args, "--env-file", ".local/convex.env"],
    { stdio: "pipe" },
  );
cli("env", "set", "LENDLOOP_FIXTURES", "development");
try {
  cli("run", "fixtures:seed", JSON.stringify(users));
} finally {
  cli("env", "remove", "LENDLOOP_FIXTURES");
}
console.log("Local development fixtures created");
