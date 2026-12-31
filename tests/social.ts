import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pool } from "../packages/db/src";

const baseURL = process.env.ORIGIN;
assert.equal(process.env.ROWHOP_ENV, "sandbox");
const origin = "https://rowhop.example";
Object.assign(process.env, {
  ORIGIN: origin,
  GOOGLE_CLIENT_ID: "google-fixture",
  GOOGLE_CLIENT_SECRET: "test-only",
  APPLE_CLIENT_ID: "apple-fixture",
  APPLE_CLIENT_SECRET: "test-only",
});
const { customers } = await import("../apps/api/src/auth");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  for (const [provider, host] of [
    ["google", "accounts.google.com"],
    ["apple", "appleid.apple.com"],
  ] as const) {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(6000);
    await page.route("**/api/auth/providers", (route) =>
      route.fulfill({ json: ["google", "apple"] }),
    );
    let destination: URL | undefined;
    await page.route("**/api/auth/sign-in/social", async (route) => {
      const body = route.request().postDataJSON();
      assert.equal(body.provider, provider);
      assert.equal(body.callbackURL, "/join");
      const response = await customers.handler(
        new Request(`${origin}/api/auth/sign-in/social`, {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      assert.equal(response.status, 200);
      const data = await response.json();
      destination = new URL(data.url);
      assert.equal(destination.hostname, host);
      assert.equal(
        destination.searchParams.get("redirect_uri"),
        `${origin}/api/auth/callback/${provider}`,
      );
      assert.ok(destination.searchParams.get("state"));
      assert.ok(!data.url.includes("test-only"));
      await route.fulfill({ json: data });
    });
    await page.route("https://**/*", (route) =>
      route.fulfill({ contentType: "text/html", body: "Local identity fixture" }),
    );
    await page.goto("/join#test-invite");
    await page.getByRole("button", { name: new RegExp(`Continue with ${provider}`, "i") }).click();
    await page.waitForURL((url) => url.hostname === host);
    assert.ok(destination);
    await page.goto("/join?failed=1");
    await page.getByRole("alert").waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("rowhop.invitation")), null);
    await page.getByLabel("Email address").waitFor();
    await page.close();
    console.log(provider, "authorization redirect and cancellation passed");
  }
} finally {
  await browser.close();
  await pool.end();
}
