import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { X509Certificate, createHash } from "node:crypto";
const leaf = new X509Certificate(readFileSync(".local/tls/server.crt"));
const pin = createHash("sha256")
  .update(leaf.publicKey.export({ type: "spki", format: "der" }))
  .digest("base64");
const brave = "/opt/brave.com/brave/brave";
const browser = await chromium.launch({
  executablePath: existsSync(brave) ? brave : undefined,
  args: [
    "--host-resolver-rules=MAP lendloop.local 127.0.0.1",
    "--ignore-certificate-errors-spki-list=" + pin,
  ],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(18000);
  page.on("requestfailed", (req) =>
    console.log(
      "Request failed",
      new URL(req.url()).hostname.replace(/^[^.]+\.clerk/, "instance.clerk"),
      req.failure()?.errorText,
    ),
  );
  page.on("pageerror", (err) => console.log("Browser error", err.name));
  await page.goto("https://lendloop.local/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .locator('input[name="identifier"],input[type="email"]')
    .first()
    .waitFor();
  console.log("Clerk sign-in opened on the HTTPS board");
} finally {
  await browser.close();
}
