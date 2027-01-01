// Compare two local builds at the same animation time using the same GPU.
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { chromium } from "playwright-core";

const baseline = process.env.VIEWER_ROOT;
assert.ok(baseline, "Set VIEWER_ROOT to the public directory of the original build");
const app = express();
app.use("/before", express.static(baseline));
app.use("/after", express.static("apps/web/public"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;

async function capture(build, venue) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 330 },
    reducedMotion: "reduce",
  });
  try {
    await page.goto(`${origin}/${build}/${venue}/view.html`);
    const world = page.locator("#world[data-loaded=true]");
    await world.waitFor();
    const seat = venue === "cinema" ? "F8" : "213-9-19";
    const other = venue === "cinema" ? "F9" : "108-6-20";
    const send = (reference) =>
      page.evaluate((data) => window.postMessage(data, location.origin), {
        type: "seat",
        seat,
        reference,
        sold: ["E7", "E9", "C4", "D8"],
      });
    const frames = {};
    async function save(name) {
      // The renderer switches from the drag cache to the settled camera.
      await page.waitForTimeout(550);
      frames[name] = await world.screenshot();
    }
    await send("");
    await save("single");
    await world.evaluate((el) => {
      for (let i = 0; i < 8; i++)
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    });
    await save("turned");
    await send(other);
    await page.locator("#pinned").waitFor();
    await save("comparison");
    const toggle = page.locator(venue === "cinema" ? "#audience" : "#crowd");
    await toggle.evaluate((input) => input.click());
    await save("empty");
    await toggle.evaluate((input) => input.click());
    await send("");
    await save("restored");
    // Advance playback by nine seconds on both builds. This catches the
    // orbit shot in the cinema and the stadium reaction after the save.
    await page.evaluate(() => {
      const button = document.querySelector("#motion");
      const original = window.requestAnimationFrame;
      let tick;
      window.requestAnimationFrame = (callback) => {
        tick = callback;
        return 987654321;
      };
      try {
        button.click();
        for (let i = 0; i <= 90; i++) tick(1000 + i * 100);
        button.click();
      } finally {
        window.requestAnimationFrame = original;
      }
    });
    await save("animated");
    return frames;
  } finally {
    await page.close();
  }
}
async function differences(page, a, b) {
  if (a.equals(b)) return 0;
  return page.evaluate(
    async (sources) => {
      const arrays = [];
      for (const src of sources) {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        arrays.push(ctx.getImageData(0, 0, img.width, img.height).data);
      }
      const [x, y] = arrays;
      if (x.length !== y.length) throw Error("Mismatched viewport");
      let count = 0;
      for (let i = 0; i < x.length; i += 4)
        if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) count++;
      return count;
    },
    [a, b].map((data) => "data:image/png;base64," + data.toString("base64")),
  );
}

try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ["--enable-unsafe-swiftshader"],
  });
  const decoder = await browser.newPage();
  for (const venue of ["cinema", "stadium"]) {
    const original = await capture("before", venue);
    const current = await capture("after", venue);
    for (const mode of Object.keys(original)) {
      const pixels = await differences(decoder, original[mode], current[mode]);
      console.log(venue, mode, pixels, "changed pixels");
      // Allow isolated rasterization differences below 0.01% at 390 × 282.
      assert.ok(pixels <= 10, `${venue} ${mode} changed ${pixels} pixels`);
    }
    assert.ok(!current.single.equals(current.turned));
    assert.ok(!current.comparison.equals(current.empty));
    assert.ok((await differences(decoder, current.single, current.restored)) <= 10);
    assert.ok(!current.single.equals(current.animated));
    console.log(venue, "six matching screenshots including motion and audience reset");
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
