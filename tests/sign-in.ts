import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { login } from "./journeys";

const baseURL = process.env.ORIGIN;
assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage({ baseURL });
  await page.goto("/login");
  await page.getByRole("link", { name: /local inbox/ }).waitFor();
  await page.route(
    "**/send-verification-otp",
    (r) => r.fulfill({ status: 429, headers: { "x-retry-after": "2" }, json: {} }),
    { times: 1 },
  );
  const email = `sandbox-${randomUUID()}@example.com`;
  await page.getByLabel("Email address").fill(email);
  await page.getByText("Send code").click();
  await page.getByText(/Too many requests/).waitFor();
  assert.ok(await page.getByText("Send code").isDisabled());
  await login(page, email);
  await page.waitForURL("**/tickets");
  await page.getByText(email).waitFor();
  console.log("Rate limit feedback, retry, Mailpit delivery, verification and wallet passed");
} finally {
  await browser.close();
}
