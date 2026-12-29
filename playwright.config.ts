import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

const baseURL = "http://127.0.0.1:3100";
const brave = "/opt/brave.com/brave/brave";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    baseURL,
    launchOptions:
      !process.env.CI && existsSync(brave) ? { executablePath: brave } : {},
  },
  webServer: {
    reuseExistingServer: !process.env.CI,
    command: "pnpm dev --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    env: { NEXT_PUBLIC_DEMO: "true" },
  },
});
