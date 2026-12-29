import { test, expect, type Page } from "@playwright/test";

// Each tab has an independent session and shares the demo database.
async function login(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.locator("header summary")).toBeVisible();
}
async function request(page: Page) {
  await page.getByRole("link", { name: /Cordless drill/ }).click();
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Start date").fill(day);
  await page.getByLabel("End date").fill(day);
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
}
test("loan decisions reach both borrowers and keep names out of moderation", async ({
  page: borrower,
  context,
}) => {
  await login(borrower, "Maya Chen");
  await borrower.goto("/admin");
  await expect(borrower.locator("main").getByRole("alert")).toContainText(
    "Admin access required",
  );
  await borrower.goto("/");
  await request(borrower);
  const second = await context.newPage();
  await login(second, "Sam Rivera");
  await request(second);
  const owner = await context.newPage();
  await login(owner, "Eli Brooks");
  await owner.goto("/incoming");
  await expect(owner.getByText(/Reminders sent.*1/)).toBeVisible();
  const card = owner.getByRole("article").filter({ hasText: "Maya Chen" });
  const approve = card.getByRole("button", { name: "Approve" });
  await approve.press("Enter");
  const modal = owner.getByRole("dialog");
  await expect(modal).toContainText("other pending requests");
  await owner.keyboard.press("Escape");
  await expect(approve).toBeFocused();
  await approve.click();
  await modal.getByRole("button", { name: "Confirm" }).click();
  await expect(borrower.getByText("Approved", { exact: true })).toBeVisible();
  await expect(second.getByText("Declined", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Mark returned" }).click();
  await modal.getByRole("button", { name: "Confirm" }).click();
  await expect(borrower.getByText("Returned", { exact: true })).toBeVisible();
  const admin = await context.newPage();
  await login(admin, "Alex Morgan");
  await admin.goto("/admin");
  await admin.addStyleTag({ content: "html {zoom: 2}" });
  expect(
    await admin.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(admin.getByText("Returned", { exact: true })).toBeVisible();
  await expect(admin.locator("main").getByText(/Maya Chen/)).toHaveCount(0);
  const drill = admin
    .getByRole("article")
    .filter({ hasText: "Cordless drill" })
    .filter({ has: admin.getByRole("button", { name: "Edit listing" }) });
  await drill.getByRole("button", { name: "Edit listing" }).click();
  await admin
    .getByRole("dialog")
    .getByLabel("Tool name")
    .fill("Cordless drill 18V");
  await admin.getByRole("button", { name: "Save changes" }).click();
  await expect(drill).toContainText("Cordless drill 18V");
  await admin.getByRole("button", { name: "Remove badge" }).click();
  await expect(admin.getByRole("button", { name: "Remove badge" })).toHaveCount(
    0,
  );
});
test("member publishes and retires a listing in a narrow layout", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 800 });
  await login(page, "Sam Rivera");
  await page.goto("/listings");
  await page.getByRole("button", { name: "Add listing" }).click();
  await page.getByLabel("Tool name").fill("test@example.com");
  await page.getByLabel("Category").selectOption("garden");
  await page.getByLabel("Condition").selectOption("new");
  await page.getByLabel("Description").fill("Small trowel");
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "contact",
  );
  await page.getByLabel("Tool name").fill("Trowel");
  await page.getByRole("button", { name: "Publish listing" }).click();
  const card = page.getByRole("article").filter({ hasText: "Trowel" });
  await card.getByRole("button", { name: "Edit listing" }).click();
  await page.getByRole("dialog").getByLabel("Tool name").fill("Garden Trowel");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(card).toContainText("Garden Trowel");
  await card.getByRole("button", { name: "Retire" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm" })
    .click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("retiring an active loan keeps the return action and the listing stays retired", async ({
  page,
  context,
}) => {
  await login(page, "Alex Morgan");
  await page.goto("/admin");
  const listing = page
    .getByRole("article")
    .filter({ hasText: "Pressure washer" })
    .filter({ has: page.getByRole("button", { name: "Retire" }) });
  await listing.getByRole("button", { name: "Retire" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Retired", { exact: true })).toBeVisible();
  const owner = await context.newPage();
  await login(owner, "Eli Brooks");
  await owner.goto("/incoming");
  await owner.getByRole("button", { name: "Mark returned" }).click();
  await owner.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Returned", { exact: true })).toBeVisible();
  const guest = await context.newPage();
  await guest.goto("/");
  await expect(guest.getByText("Cordless drill")).toBeVisible();
  await expect(guest.getByText("Pressure washer")).toHaveCount(0);
});
