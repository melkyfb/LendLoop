import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const path = "/opt/brave.com/brave/brave";
const browser = await chromium.launch(
  existsSync(path) ? { executablePath: path } : {},
);
try {
  const ctx = await browser.newContext({
    baseURL: "http://127.0.0.1:3168",
    viewport: { width: 1280, height: 780 },
    deviceScaleFactor: 1.5,
    reducedMotion: "reduce",
  });
  const main = await ctx.newPage();
  ctx.setDefaultTimeout(6000);
  const button = (page, name) => page.getByRole("button", { name });
  const snap = async (page, n) => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "demo/assets/" + n + ".png",
      animations: "disabled",
    });
  };
  await main.goto("/");
  await main.getByText("Cordless drill").click({ trial: true });
  await snap(main, 1);
  await main.getByRole("searchbox").fill("drill");
  await snap(main, 2);
  await main.getByText("Cordless drill").click();
  await button(main, "Sign in to borrow").click();
  await button(main, /Maya Chen/).click();
  const date = (n) =>
    new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await main.getByLabel("Start date").fill(date(1));
  await main.getByLabel("End date").fill(date(3));
  await main.getByLabel("End date").blur();
  await snap(main, 3);
  await button(main, "Request to borrow").click();
  await main.getByText("Pending", { exact: true }).waitFor();
  await snap(main, 4);
  const owner = await ctx.newPage();
  await owner.goto("/");
  await button(owner, "Sign in").click();
  await button(owner, /Eli Brooks/).click();
  await owner.locator("header summary").waitFor();
  await owner.goto("/incoming");
  const drill = owner
    .getByRole("article")
    .filter({ hasText: "Cordless drill" });
  await button(drill, "Approve").click();
  await snap(owner, 5);
  await button(owner, "Confirm").click();
  await main.getByText("Approved", { exact: true }).waitFor();
  await main.locator("main summary").click();
  await snap(main, 6);
  const sam = await ctx.newPage();
  await sam.goto("/");
  await button(sam, "Sign in").click();
  await button(sam, /Sam Rivera/).click();
  await sam.locator("header summary").waitFor();
  await sam.goto("/requests");
  await sam.getByText(/Reminders sent.*1/).waitFor();
  await snap(sam, 7);
  await button(drill, "Mark returned").click();
  await snap(owner, 8);
  await button(owner, "Confirm").click();
  await main.getByText("Returned", { exact: true }).waitFor();
  await snap(main, 9);
} finally {
  await browser.close();
}
