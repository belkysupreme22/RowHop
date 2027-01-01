// Serve only the built viewer and this measurement page on loopback.
import express from "express";
import { chromium } from "playwright-core";
import { execFile } from "node:child_process";
import { once } from "node:events";

const venue = process.argv.includes("--cinema") ? "cinema" : "stadium";
async function measure(venue) {
  const frame = document.querySelector("iframe");
  const world = frame.contentDocument.querySelector("#world");
  const win = frame.contentWindow;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  while (!world.dataset.loaded) {
    if (world.dataset.fallback || performance.now() > 30000) throw Error("Viewer not ready");
    await sleep(50);
  }
  const readyMs = Math.round(performance.now());
  const canvas = world.querySelector("canvas");
  const gl = canvas.getContext("webgl2");
  const clear = gl.clear.bind(gl);
  const bind = gl.bindFramebuffer.bind(gl);
  let target = null;
  gl.bindFramebuffer = (kind, value) => {
    if (kind !== gl.READ_FRAMEBUFFER) target = value;
    return bind(kind, value);
  };
  // Count submitted triangles independently of frame pacing and adaptive DPR.
  let triangles = 0;
  for (const name of [
    "drawArrays",
    "drawElements",
    "drawArraysInstanced",
    "drawElementsInstanced",
  ]) {
    const draw = gl[name].bind(gl);
    gl[name] = (...args) => {
      if (args[0] === gl.TRIANGLES) {
        const vertices = args[name.startsWith("drawArrays") ? 2 : 1];
        triangles += (vertices / 3) * (name.endsWith("Instanced") ? args.at(-1) : 1);
      }
      return draw(...args);
    };
  }
  let frames = [];
  gl.clear = (mask) => {
    if (!target) frames.push(performance.now());
    clear(mask);
  };
  const results = [];
  for (const mode of ["watch", "turn", "compare"]) {
    const split = mode === "compare";
    win.postMessage(
      {
        type: "seat",
        seat: venue === "cinema" ? "F8" : "213-9-19",
        reference: split ? (venue === "cinema" ? "F9" : "108-6-20") : "",
      },
      location.origin,
    );
    frame.style.height = split ? "350px" : "220px";
    const pan =
      mode === "turn"
        ? setInterval(
            () => world.dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowRight" })),
            80,
          )
        : null;
    await sleep(1300);
    frames = [];
    triangles = 0;
    await sleep(6000);
    clearInterval(pan);
    const stamps = frames.filter((_, i) => !split || i % 2 === 0);
    const intervals = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * 10) / 10);
    if (!intervals.length) throw Error("No frames delivered");
    const fps = (1000 * intervals.length) / (stamps.at(-1) - stamps[0]);
    results.push({
      mode,
      fps: +fps.toFixed(1),
      p95Ms: [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)],
      pixels: canvas.width,
      trianglesPerFrame: Math.round(triangles / stamps.length),
      slowFrames: intervals.filter((ms) => ms > 55).length,
      intervals,
    });
  }
  return {
    venue,
    agent: navigator.userAgent,
    width: innerWidth,
    dpr: devicePixelRatio,
    readyMs,
    results,
  };
}
const app = express();
const port = process.env.SIMULATOR ? 4818 : 4817;
const origin = "http://127.0.0.1:" + port;
app.use(express.static(process.env.VIEWER_ROOT ?? "apps/web/public"));
app.get("/measure", (_, res) =>
  res
    .type("html")
    .send(`<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#161718"><iframe style="border:0;width:350px;height:220px" src="/${venue}/view.html"></iframe>
<script>onload=async()=>{let body;try{body=await (${measure})("${venue}")}catch(e){body={error:e.message}}await fetch('/result',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})}</script>`),
);
const server = app.listen(port, "127.0.0.1");
await once(server, "listening");
let browser, timer;
try {
  const done = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error("Viewer timed out")), 80000);
    app.post("/result", express.json(), (req, res) => {
      res.end();
      resolve(req.body);
    });
  });
  if (process.env.SIMULATOR) {
    // Keep the HTTP server responsive while Safari launches.
    execFile(
      "xcrun",
      ["simctl", "openurl", process.env.SIMULATOR, origin + "/measure"],
      (error) => {
        if (error) console.error(error.message);
      },
    );
  } else {
    browser = await chromium.launch({
      executablePath: process.env.CHROME,
      args: ["--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto(origin + "/measure");
  }
  const data = await done;
  if (data.error) throw Error(data.error);
  console.log(JSON.stringify(data));
} finally {
  clearTimeout(timer);
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
