import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseEnv } from "node:util";
const { createClerkClient } = createRequire(
  import.meta.resolve("@clerk/nextjs"),
)("@clerk/backend");
const file = ".local/clerk.env";
mkdirSync(".local", { recursive: true, mode: 0o700 });
async function setup() {
  const env = existsSync(file)
    ? parseEnv(readFileSync(file, "utf8"))
    : process.env;
  let publishableKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    secretKey = env.CLERK_SECRET_KEY;
  if (!publishableKey && !secretKey && process.argv.includes("--create")) {
    const app = await createClerkClient(
      {},
    ).__experimental_accountlessApplications.createAccountlessApplication({
      source: "nextjs",
    });
    publishableKey = app.publishableKey;
    secretKey = app.secretKey;
    if (app.claimUrl)
      writeFileSync(".local/clerk-claim.txt", app.claimUrl + "\n", {
        mode: 0o600,
        flag: "wx",
      });
  }
  if (
    !publishableKey?.startsWith("pk_test_") ||
    !secretKey?.startsWith("sk_test_")
  )
    throw Error("missing_keys");
  const domain = Buffer.from(publishableKey.slice(8), "base64")
    .toString()
    .replace(/\$$/, "");
  if (!/^[a-z0-9.-]+$/i.test(domain)) throw Error("bad_domain");
  if (!existsSync(file))
    writeFileSync(
      file,
      [
        "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=" + publishableKey,
        "CLERK_SECRET_KEY=" + secretKey,
        "CLERK_JWT_ISSUER_DOMAIN=https://" + domain,
        "",
      ].join("\n"),
      { mode: 0o600, flag: "wx" },
    );
  const client = createClerkClient({ publishableKey, secretKey });
  const claims = { aud: "convex", email_verified: "{{user.email_verified}}" };
  const result = await client.jwtTemplates.list();
  let template = result.data.find((t) => t.name === "convex");
  if (!template)
    template = await client.jwtTemplates.create({
      name: "convex",
      claims,
      lifetime: 60,
    });
  if (
    template.claims.aud !== "convex" ||
    template.claims.email_verified !== claims.email_verified
  )
    throw Error("template_mismatch");
  console.log("Clerk development instance and convex JWT template verified.");
}
setup().catch((error) => {
  console.error(
    "Clerk setup failed:",
    error.status ?? error.cause?.code ?? "local",
    error.errors?.map((e) => e.code) ??
      (["missing_keys", "bad_domain", "template_mismatch"].includes(
        error.message,
      )
        ? error.message
        : "request_failed"),
  );
  process.exitCode = 1;
});
