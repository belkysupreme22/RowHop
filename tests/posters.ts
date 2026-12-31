import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage({
    baseURL: process.env.ORIGIN,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  page.setDefaultTimeout(10000);
  await page.goto("/");
  await page.locator(".times a").first().waitFor();
  const title = page.locator(".feature h2");
  assert.equal(await title.innerText(), "Umbra");
  await page.locator(".leaving").waitFor();
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/deal.png` });
  assert.equal(await title.innerText(), "Addis Derby");
  assert.equal(await page.locator(".decknav,.autoplay,.dot").count(), 0);
  await page.keyboard.press("Tab");
  await page.locator(".fav").focus();
  await page.waitForTimeout(6300);
  assert.equal(await title.innerText(), "Addis Derby");
  await page.locator(".fav").blur();
  await page.getByRole("heading", { name: "Umbra" }).waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".autoplay").waitFor({ state: "hidden" });
  await page.waitForTimeout(6300);
  assert.equal(await title.innerText(), "Umbra");
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 846 });
    for (const route of ["/", "/seats"]) {
      await page.goto(route);
      await page
        .locator(route === "/" ? ".times a" : ".chairmap")
        .first()
        .waitFor();
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${route} at ${width}`,
      );
      if (process.env.CAPTURE)
        await page.screenshot({
          path: `${process.env.CAPTURE}/${route === "/" ? "home" : "seats"}${width}.png`,
        });
    }
  }
  console.log(
    "Automatic deal, keyboard pause, resume, reduced motion and responsive layouts passed",
  );
} finally {
  await browser.close();
}
