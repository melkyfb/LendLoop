import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const executablePath = "/opt/brave.com/brave/brave";
const browser = await chromium.launch(
  existsSync(executablePath) ? { executablePath } : {},
);
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  await page.goto("http://127.0.0.1:3170/");
  await page.getByText(/Sample data stored/).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "demo/assets/mobile.png" });
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Admin/ }).click();
  await page.locator("header summary").waitFor();
  await page.goto("http://127.0.0.1:3170/admin");
  const section = page
    .locator("main section")
    .filter({ hasText: /overdue reminder/ });
  await section.waitFor();
  await section.screenshot({ path: "demo/assets/admin.png" });
} finally {
  await browser.close();
}
