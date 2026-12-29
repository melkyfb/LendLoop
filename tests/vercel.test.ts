import { expect, test } from "vitest";
import { validate } from "../infra/vercel-check.mjs";
test("demo deploys reject live services and backend secrets", () => {
  const demo = { NEXT_PUBLIC_DEMO: "true" };
  expect(() => validate("demo", "preview", demo)).not.toThrow();
  for (const key of [
    "CLERK_SECRET_KEY",
    "NEXT_PUBLIC_CONVEX_URL",
    "OVERDUE_TOKEN",
    "CONVEX_DEPLOY_KEY",
  ])
    expect(() =>
      validate("demo", "preview", { ...demo, [key]: "example" }),
    ).toThrow();
});
test("live targets reject local URLs and mismatched credentials", () => {
  const live = {
    NEXT_PUBLIC_DEMO: "false",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_example",
    CLERK_SECRET_KEY: "sk_test_example",
    NEXT_PUBLIC_CONVEX_URL: "https://example.convex.cloud",
  };
  expect(() => validate("live", "preview", live)).not.toThrow();
  expect(() => validate("live", "production", live)).toThrow();
  expect(() =>
    validate("live", "preview", {
      ...live,
      NEXT_PUBLIC_CONVEX_URL: "https://lendloop.local:8443",
    }),
  ).toThrow();
});
