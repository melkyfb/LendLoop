import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
export function validate(mode, target, env) {
  if (
    !["demo", "live"].includes(mode) ||
    !["preview", "production"].includes(target)
  )
    throw Error("Unknown release target");
  if (
    Object.keys(env).some(
      (key) =>
        env[key] &&
        /^(CONVEX_SELF_HOSTED_ADMIN_KEY|CONVEX_DEPLOY_KEY|EVENT_SECRET|CALLBACK_SECRET|OVERDUE_TOKEN|POSTGRES_PASSWORD|N8N_ENCRYPTION_KEY)$/.test(
          key,
        ),
    )
  )
    throw Error("Backend credentials must stay off Vercel");
  if (mode === "demo") {
    if (
      env.NEXT_PUBLIC_DEMO !== "true" ||
      env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
      env.CLERK_SECRET_KEY ||
      env.NEXT_PUBLIC_CONVEX_URL
    )
      throw Error("Use an isolated demo project without service credentials");
    return;
  }
  const tier = target === "production" ? "live" : "test";
  if (
    env.NEXT_PUBLIC_DEMO !== "false" ||
    !env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_" + tier + "_") ||
    !env.CLERK_SECRET_KEY?.startsWith("sk_" + tier + "_")
  )
    throw Error("Configure the matching Clerk environment");
  if (
    !/^https:\/\/[a-z0-9-]+\.convex\.cloud$/.test(
      env.NEXT_PUBLIC_CONVEX_URL ?? "",
    )
  )
    throw Error("Live releases require a hosted Convex deployment");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const { MODE, TARGET } = process.env;
  validate(
    MODE,
    TARGET,
    parseEnv(readFileSync(".vercel/.env." + TARGET + ".local", "utf8")),
  );
}
