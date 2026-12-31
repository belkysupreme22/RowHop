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
  isMobile: true,
  reducedMotion: "no-preference",
});
const page = await context.newPage();
page.setDefaultTimeout(30000);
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
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      document.body.dataset[this.loop ? "loop" : "cheer"] = String(this.buffer?.duration);
    };
  });
  await page.goto("/");
  await page.locator(".times a").first().waitFor();
  await shot("home");
  await page.getByRole("button", { name: /football/i }).tap();
  await page.getByRole("heading", { name: "Addis Derby" }).waitFor();
  await page.getByText("View event →").click();
  await press("Add ticket");
  await press("Add ticket");
  await press("Choose section & seats");
  await page.getByText("213 · R9 · 18–20").waitFor();
  await page.getByText("ETB 2,400", { exact: true }).waitFor();
  await shot("arena");
  await review(page);
  await press("Lower tier");
  await page.getByRole("button", { name: /Section 108 · .*open/ }).tap();
  await page.getByRole("heading", { name: "Section 108" }).waitFor();
  await press("Row 6");
  await page.locator(".arena-seats button:enabled").first().tap();
  await page.getByRole("button", { name: "Row 6", exact: true, pressed: true }).waitFor();
  await press("Best available");
  await press("Preview seats");
  const frame = page.frameLocator("iframe");
  await frame.locator("#world[data-loaded=true]").waitFor();
  await press("Pin & change section");
  await press("Upper tier");
  await page.getByRole("button", { name: /Section 213 · .*open/ }).tap();
  await page.getByText("213 · R9 · 18–20").waitFor();
  await press("Preview seats");
  await frame.locator("#world[data-loaded=true]").waitFor();
  await frame.locator("#pinned").filter({ hasText: "108-" }).waitFor();
  await frame.locator("#label").filter({ hasText: "213-9-19" }).waitFor();
  await shot("compare");
  await press("End comparison");
  await frame.getByLabel("Zoom in").tap();
  await frame.getByText("Reset").tap();
  await frame.locator("#motion").tap();
  await frame.getByLabel("Play match").tap();
  await frame.getByText("Crowd").tap();
  await frame.getByText("Crowd").tap();
  await frame.locator("#sound").tap();
  await frame.locator("#sound[aria-pressed=true]").waitFor();
  await frame.locator("body[data-loop][data-cheer]").waitFor({ state: "attached" });
  await shot("match");
  await page.getByText("213 · R9 · 18–20").waitFor();
  console.log("Match, comparison and sound passed");
  await press("Continue");
  await login(page, "derby@example.com");
  await page.getByText("Hold seats").waitFor();
  const other = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
  await other.goto("/seats?event=football");
  const held = other.getByLabel("Section 213 · Row 9 · Seat 19 · held");
  await other.getByLabel("Section 213 · Row 9 · Seat 19 · available").waitFor();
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
  await page.getByText("Addis Derby", { exact: true }).waitFor();
  await press("Release seats");
  await page.getByText("Seats released").waitFor();
  await other.getByLabel("Section 213 · Row 9 · Seat 19 · available").waitFor();
  await other.route("**/stadium/*.webp", (route) => route.abort());
  await other.goto("/seats?event=football&preview=1");
  await other.frameLocator("iframe").locator("#world[data-fallback=plan]").waitFor();
  await other.getByRole("button", { name: "Continue" }).click();
  await other.getByLabel("Email address").waitFor();
  await other.unroute("**/stadium/*.webp");
  await other.addInitScript(() =>
    Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined }),
  );
  await other.goto("/seats?event=football&preview=1");
  await other.frameLocator("iframe").locator("#world[data-fallback=plan]").waitFor();
  assert.ok(await other.getByRole("button", { name: "Continue" }).isEnabled());
  assert.deepEqual(errors, []);
  console.log(
    "Football journey passed including touch, 3D, comparison, OTP, live hold, reload and release",
  );
} finally {
  await shot("last");
  await browser.close();
}
