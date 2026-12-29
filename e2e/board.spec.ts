import { test, expect } from "@playwright/test";

for (const width of [320, 768, 1440]) {
  test(`guest discovery at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const search = page.getByRole("searchbox");
    const drill = page.getByRole("link", { name: /Cordless drill/i });
    await expect(drill).toBeVisible();
    await expect(page.getByText("Available", { exact: true })).toHaveCount(0);
    await search.fill("drill");
    await page.getByRole("button", { name: "Garden" }).click();
    await expect(drill).toHaveCount(0);
    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(search).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await drill.press("Enter");
    await expect(
      page.getByRole("heading", { name: /Cordless drill/i }),
    ).toBeVisible();
    await page.waitForURL("**/tools/1");
    const url = page.url();
    await page.getByRole("button", { name: "Sign in to borrow" }).click();
    await page.getByRole("button", { name: /Maya Chen/ }).click();
    await expect(page.getByLabel("Start date")).toBeVisible();
    await expect(page).toHaveURL(url);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}

test("dates survive another borrower's approval", async ({ page, context }) => {
  await page.goto("/tools/1");
  await page.getByRole("button", { name: "Sign in to borrow" }).click();
  await page.getByRole("button", { name: /Maya Chen/ }).click();
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Start date").fill(date);
  await page.getByLabel("End date").fill(date);
  const other = await context.newPage();
  await other.goto("/tools/1");
  await other.getByRole("button", { name: "Sign in to borrow" }).click();
  await other.getByRole("button", { name: /Sam Rivera/ }).click();
  await other.getByLabel("Start date").fill(date);
  await other.getByLabel("End date").fill(date);
  await other.getByRole("button", { name: "Request to borrow" }).click();
  await expect(other).toHaveURL(/requests/);
  const owner = await context.newPage();
  await owner.goto("/");
  await owner.getByRole("button", { name: "Sign in" }).click();
  await owner.getByRole("button", { name: /Eli Brooks/ }).click();
  await owner.goto("/incoming");
  await owner.getByRole("button", { name: "Approve" }).click();
  await owner.getByRole("button", { name: "Confirm" }).click();
  await expect(
    page.getByRole("button", { name: "Request to borrow" }),
  ).toBeDisabled();
  await expect(page.getByLabel("Start date")).toHaveValue(date);
  await expect(page.getByLabel("End date")).toHaveValue(date);
});

test("board reflows at 200% zoom and keyboard users can reach search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.addStyleTag({ content: "body {zoom: 2}" });
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("searchbox")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    1280,
  );
});
