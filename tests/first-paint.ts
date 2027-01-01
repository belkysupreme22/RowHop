import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const baseURL = process.env.ORIGIN;
assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const samples: number[] = [];
  for (let i = 0; i < 8; i++) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 80,
      downloadThroughput: 1250000,
      uploadThroughput: 250000,
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.locator(".times a").first().waitFor();
    await page.waitForFunction(
      () => performance.getEntriesByName("first-contentful-paint").length > 0,
    );
    samples.push(
      await page.evaluate(
        () => performance.getEntriesByName("first-contentful-paint")[0].startTime,
      ),
    );
    await context.close();
  }
  const p75 = [...samples].sort((a, b) => a - b)[5];
  console.log(
    JSON.stringify({
      metric: "first-contentful-paint",
      samples,
      p75,
      unit: "ms",
      browser: browser.version(),
    }),
  );
  assert.ok(p75 <= 2500, "Home first paint exceeded 2.5 seconds");
} finally {
  await browser.close();
}
