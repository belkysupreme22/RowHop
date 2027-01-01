import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { customers, origin } from "../apps/api/src/auth";
import { pool, transaction } from "../packages/db/src";

assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.equal(new URL(origin).hostname, "127.0.0.1");
const { test } = await betterAuth({ ...customers.options, plugins: [testUtils()] }).$context;
const users: string[] = [];
async function person() {
  const email = `${randomUUID()}@example.com`;
  const user = await test.saveUser(test.createUser({ email, emailVerified: true }));
  users.push(user.id);
  const { headers } = await test.login({ userId: user.id });
  async function call(
    path: string,
    body?: object,
    version?: number,
    status = 201,
    key: string = randomUUID(),
  ) {
    const h = new Headers(headers);
    h.set("origin", origin);
    h.set("content-type", "application/json");
    h.set("idempotency-key", key);
    if (version) h.set("if-match", `"${version}"`);
    const method = !body
      ? "GET"
      : path.endsWith("/vote") || path.includes("/members/")
        ? "PATCH"
        : "POST";
    const r = await fetch(`${origin}/api/v1${path}`, {
      method,
      headers: h,
      body: JSON.stringify(body),
    });
    const data = await r.json();
    assert.equal(r.status, status, `${method} ${path} got ${r.status} ${data.code}`);
    return data;
  }
  return { email, call };
}
const show = randomUUID();
try {
  const [host, a, b, c] = await Promise.all(Array.from({ length: 4 }, person));
  await pool.query(
    `insert into performance(id,event_id,layout_id,starts_at,sales_close) select $1,event_id,layout_id,now()+interval '2 years',now()+interval '1 day' from performance where layout_id='10000000-0000-4000-8000-000000000030' limit 1`,
    [show],
  );
  const seats = Array.from({ length: 5 }, () => randomUUID());
  for (const [n, id] of seats.entries())
    await pool.query(
      "insert into performance_seat(performance_id,id,label,price,status) values($1,$2,$3,35000,'available')",
      [show, id, `D${n + 1}`],
    );
  const body = {
    performanceId: show,
    organiserSeatId: seats[0],
    friends: [a, b].map((p, i) => ({
      email: p.email,
      displayName: `Friend ${i}`,
      seatId: seats[i + 1],
    })),
  };
  const key = randomUUID();
  let p = await host.call("/plans", body, undefined, 201, key);
  assert.equal((await host.call("/plans", body, undefined, 201, key)).id, p.id);
  const path = `/plans/${p.id}`;
  const link = async (rotate: boolean) =>
    (await host.call(`${path}/link`, { rotate }, p.version, 200)).joinUrl.split("#")[1];
  const initial = await link(false);
  const token = await link(true);
  await a.call("/invitations/preview", { token: initial }, undefined, 404);
  const preview = await a.call("/invitations/preview", { token }, undefined, 200);
  assert.deepEqual(Object.keys(preview).sort(), [
    "eventTitle",
    "expiresAt",
    "startsAt",
    "venueName",
  ]);
  const claim = "/invitations/claim";
  await c.call(claim, { token }, undefined, 403);
  const [first, second] = await Promise.all([
    a.call(claim, { token }, undefined, 200),
    b.call(claim, { token }, undefined, 200),
  ]);
  p = await host.call(path, undefined, undefined, 200);
  const change = `${path}/members/${first.memberId}`;
  await b.call(change, { action: "release" }, p.version, 403);
  const version = p.version;
  p = await a.call(`${path}/vote`, { vote: "declined" }, version, 200);
  await b.call(`${path}/vote`, { vote: "going" }, version, 412);
  p = await b.call(`${path}/vote`, { vote: "going" }, p.version, 200);
  const quote = (status: number) =>
    host.call(
      "/quotes",
      { performanceId: show, seatIds: seats.slice(0, 3), planId: p.id, planVersion: p.version },
      undefined,
      status,
    );
  await quote(409);
  p = await host.call(
    change,
    { action: "replace", replacementName: "New", replacementEmail: c.email },
    p.version,
    200,
  );
  await a.call(path, undefined, undefined, 404);
  await a.call(claim, { token }, undefined, 403);
  const fresh = await c.call(claim, { token }, undefined, 200);
  assert.notEqual(fresh.memberId, first.memberId);
  const stable = () => p.members.find((m: { id: string }) => m.id === second.memberId);
  assert.equal(stable().seatId, seats[2]);
  assert.equal(stable().vote, "going");
  p = await c.call(`${path}/vote`, { vote: "going" }, p.version + 1, 200);
  const q = await quote(201);
  p = await c.call(`${path}/vote`, { vote: "declined" }, p.version, 200);
  await host.call("/holds", { quoteId: q.id }, undefined, 412);
  p = await host.call(
    `${path}/members/${fresh.memberId}`,
    { action: "keep_extra" },
    p.version,
    200,
  );
  const extra = p.members.find((m: { role: string }) => m.role === "extra");
  assert.equal(extra.seatId, seats[1]);
  p = await host.call(`${path}/members/${extra.id}`, { action: "release" }, p.version, 200);
  assert.equal(p.members.length, 2);
  assert.equal(stable().vote, "going");
  const reassign = `${path}/members/${second.memberId}`;
  p = await host.call(reassign, { action: "reassign", seatId: seats[3] }, p.version, 200);
  assert.equal(stable().vote, "waiting");
  p = await b.call(`${path}/vote`, { vote: "going" }, p.version, 200);
  const final = await host.call("/quotes", {
    performanceId: show,
    seatIds: [seats[0], seats[3]],
    planId: p.id,
    planVersion: p.version,
  });
  await host.call("/holds", { quoteId: final.id });
  p = await b.call(path, undefined, undefined, 200);
  assert.equal(p.state, "held");
  assert.ok(!p.holdId);
  await b.call(`${path}/vote`, { vote: "declined" }, p.version, 409);
  console.log(
    "Group ownership, privacy, rotation, stale votes, release, replacement, extra seats, reassignment and hold freeze passed",
  );
} finally {
  await transaction(async (db) => {
    await db.query("delete from performance_seat where performance_id=$1", [show]);
    await db.query("delete from seat_hold where performance_id=$1", [show]);
    await db.query("delete from quote where performance_id=$1", [show]);
    await db.query("delete from claim_receipt where actor=any($1)", [users]);
    await db.query("delete from group_command where actor=any($1)", [users]);
    await db.query(
      "delete from participant where plan_id in (select id from plan where performance_id=$1)",
      [show],
    );
    await db.query("delete from plan where performance_id=$1", [show]);
    await db.query("delete from performance where id=$1", [show]);
    await db.query("delete from outbox_event where resource_id=$1", [show]);
    await db.query('delete from "user" where id=any($1)', [users]);
  });
  await pool.end();
}
