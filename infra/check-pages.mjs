import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
const brave = "/opt/brave.com/brave/brave";
const browser = await chromium.launch(
  !process.env.CI && existsSync(brave) ? { executablePath: brave } : {},
);
try {
  const context = await browser.newContext();
  const base =
    "http://127.0.0.1:3180" + (process.env.PAGES_PATH ?? "/LendLoop") + "/";
  const external = [];
  context.on("request", (req) => {
    if (!req.url().startsWith(base) && req.url().startsWith("http"))
      external.push(new URL(req.url()).origin);
  });
  const page = await context.newPage();
  await page.goto(base);
  await page.getByRole("link", { name: /Cordless drill/ }).click();
  await page.waitForURL("**/tool/?id=1");
  await page.reload();
  await page.getByRole("button", { name: "Sign in to borrow" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Borrower/ })
    .first()
    .click();
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Start date").fill(date);
  await page.getByLabel("End date").fill(date);
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  const owner = await context.newPage();
  await owner.goto(base);
  await owner.getByRole("button", { name: "Sign in" }).click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: /Lender/ })
    .click();
  await owner.getByRole("link", { name: "Incoming requests" }).first().click();
  const card = owner.getByRole("article").filter({ hasText: "Cordless drill" });
  for (const [action, state] of [
    ["Approve", "Approved"],
    ["Mark returned", "Returned"],
  ]) {
    await card.getByRole("button", { name: action }).click();
    await owner.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(state, { exact: true })).toBeVisible();
  }
  expect(external).toEqual([]);
  console.log(
    "Static board, direct reload, two-tab lending journey and origin isolation passed.",
  );
} finally {
  await browser.close();
}
