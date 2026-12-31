import assert from "node:assert/strict";

const base = process.env.ORIGIN ?? "http://127.0.0.1:4810";
const get = (url: string, headers: Record<string, string> = {}) =>
  fetch(base + url, { headers, signal: AbortSignal.timeout(7000) });
assert.equal((await get("/api/v1/ready")).status, 200);
assert.ok((await (await get("/")).text()).includes("Umbra"));
assert.match((await get("/posters-v1.png")).headers.get("cache-control") ?? "", /immutable/);
for (const path of ["/tickets", "/login", "/join"]) {
  const page = await get(path);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(page.headers.get("link")?.includes(".md") ?? false, false);
  assert.equal((await get(`${path}.md`)).status, 404);
  assert.equal((await get(path, { accept: "text/markdown" })).status, 406);
}
const denied = await get("/api/v1/me");
assert.equal(denied.status, 401);
assert.equal(denied.headers.get("x-request-id"), (await denied.json()).requestId);
const stream = "/api/v1/performances/10000000-0000-4000-8000-000000000021/stream?after=0";
for (const cursor of [0, 1]) {
  const response = await get(stream, { "Last-Event-ID": String(cursor) });
  const reader = response.body?.getReader();
  assert.ok(reader);
  const first = await reader.read();
  assert.ok(new TextDecoder().decode(first.value).startsWith(`id: ${cursor + 1}\n`));
  await reader.cancel();
}
console.log("Readiness, SSR, cache controls, correlation and inventory reconnect passed");
