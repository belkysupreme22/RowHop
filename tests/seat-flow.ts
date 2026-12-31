import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { login, review } from "./journeys";

const baseURL = process.env.ORIGIN;
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  baseURL,
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors: string[] = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message.slice(0, 120));
});
page.on("response", (r) => {
  if (r.status() >= 400 && r.status() !== 401) console.log(r.status(), new URL(r.url()).pathname);
});
const shot = async (name: string) => {
  if (process.env.CAPTURE)
    await page.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, fullPage: true });
};
const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
try {
  await page.goto("/");
  await page.locator(".times a").first().waitFor();
  await shot("home");
  const cdp = await page.context().newCDPSession(page);
  for (const x of [280, 230, 160, 80])
    await cdp.send("Input.dispatchTouchEvent", {
      type: x === 280 ? "touchStart" : "touchMove",
      touchPoints: [{ x, y: 310 }],
    });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.getByRole("heading", { name: "Addis Derby" }).waitFor();
  await press("Previous poster");
  await page.getByText("View event →").click();
  await press("Add ticket");
  await press("Add ticket");
  await shot("event");
  await press("See times & seats");
  await page.locator(".chairmap").waitFor();
  await page.locator(".days button").nth(1).click();
  await press("18:30");
  await page.getByText("F7, F8, F9").waitFor();
  await shot("map");
  await review(page);
  await press("Full map");
  assert.equal(await page.locator(".seatrow button").count(), 160);
  await press("Centre rows");
  await press("Seat list");
  await press("Seat map");
  await press("Preview seats");
  const frame = page.frameLocator("iframe");
  await frame.locator("#world[data-loaded=true]").waitFor({ timeout: 30000 });
  await frame.getByText("F8", { exact: true }).waitFor();
  await shot("view");
  await press("Compare");
  await frame.locator("#pinned").waitFor();
  await press("F9");
  await frame.getByText("F9", { exact: true }).waitFor();
  await frame.getByLabel("Zoom in").click();
  await frame.getByText("1.25×").waitFor({ state: "attached" });
  await frame.getByText("Reset").click();
  await press("End comparison");
  await press("Continue");
  await login(page, "cinema@example.com");
  await page.getByText("Hold seats").waitFor();
  const other = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
  await other.goto(page.url());
  const held = other.getByLabel("Row F · Seat 8 · held");
  await other.getByLabel("Row F · Seat 8 · available").waitFor();
  await press("Hold seats");
  await page.getByText(/Seats held for/).waitFor();
  await held.waitFor();
  await page.reload();
  await page.getByText(/Seats held for/).waitFor();
  await shot("hold");
  await page.locator(".receipt").getByText("My tickets").click();
  await page
    .getByText(/Resume hold · 3/)
    .first()
    .click();
  await press("Release seats");
  await page.getByText("Seats released").waitFor();
  await other.getByLabel("Row F · Seat 8 · available").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Seat journey passed including touch, 3D, comparison, OTP, live hold, reload and release",
  );
} finally {
  await shot("last");
  await browser.close();
}
