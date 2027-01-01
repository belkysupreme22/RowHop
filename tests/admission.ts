import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { customers, origin } from "../apps/api/src/auth";
import { pool, reconcilePayments } from "../packages/db/src";
import { cleanup } from "./checkout-fixtures";

assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.equal(new URL(origin).hostname, "127.0.0.1");
const { test } = await betterAuth({ ...customers.options, plugins: [testUtils()] }).$context;
const users: string[] = [];
const base = `${origin}/api/v1`;
async function buyer() {
  const u = await test.saveUser(
    test.createUser({ email: `${randomUUID()}@example.com`, emailVerified: true }),
  );
  users.push(u.id);
  const { headers } = await test.login({ userId: u.id });
  return async (
    path: string,
    body?: object,
    status: number | number[] = body ? 201 : 200,
    key: string = randomUUID(),
    method = body ? "POST" : "GET",
  ) => {
    const h = new Headers(headers);
    h.set("origin", origin);
    h.set("content-type", "application/json");
    h.set("idempotency-key", key);
    const r = await fetch(base + path, { method, headers: h, body: JSON.stringify(body) });
    const data = await r.json();
    assert.ok(
      (Array.isArray(status) ? status : [status]).includes(r.status),
      `${method} ${path} returned ${r.status} ${data.code}`,
    );
    return data;
  };
}

import { generate } from "otplib";
import { request } from "playwright-core";
import { provision } from "../apps/api/src/venue/provision";

const staff = await provision();
const ctx = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
const shows: string[] = [];
async function send(path: string, data: object, status = 200, key: string = randomUUID()) {
  const response = await ctx.post(`/api/v1${path}`, { data, headers: { "Idempotency-Key": key } });
  assert.equal(response.status(), status, `${path} returned ${response.status()}`);
  return response.json();
}
let cinemaCode = "";
async function run(stadium: boolean) {
  const actor = await buyer(),
    other = await buyer();
  const id = randomUUID();
  shows.push(id);
  const venue = stadium
    ? "10000000-0000-4000-8000-000000000041"
    : "10000000-0000-4000-8000-000000000031";
  await pool.query(
    `insert into performance(id,event_id,layout_id,starts_at,sales_close)
 select $1,event_id,layout_id,now()+interval '1 hour',now()+interval '40 minutes' from performance p join cinema_layout l on p.layout_id=l.id where l.venue=$2 limit 1`,
    [id, venue],
  );
  const seats = Array.from({ length: 7 }, () => randomUUID());
  for (const [i, seat] of seats.entries())
    await pool.query(
      "insert into performance_seat(performance_id,id,label,price,status) values ($1,$2,$3,35000,'available')",
      [id, seat, stadium ? `213-9-${18 + i}` : `F${7 + i}`],
    );
  const gate = "North",
    deviceId = randomUUID();
  const blockPath = `/ops/performances/${id}/blocks`;
  const block = { seatIds: [seats[0]], blocked: true, reason: "Repair" };
  await send(blockPath, block, 403);
  await pool.query("insert into operator_grant values($1,$2)", [staff.id, venue]);
  await send(blockPath, block);
  await actor("/quotes", { performanceId: id, seatIds: [seats[0]] }, 409);
  await send(blockPath, { ...block, blocked: false });
  async function purchase(ids: string[]) {
    const q = await actor("/quotes", { performanceId: id, seatIds: ids });
    const hold = await actor("/holds", { quoteId: q.id });
    const o = await actor("/orders", { holdId: hold.id, acceptedTermsRevision: 1 });
    const a = await actor(
      `/orders/${o.id}/attempts`,
      { provider: "sandbox", scenario: "approve", revision: o.revision },
      202,
    );
    await pool.query("update sandbox_result set ready_at=now() where attempt_id=$1", [a.id]);
    await reconcilePayments();
    const paid = await actor(`/orders/${o.id}`);
    const pass = `/tickets/${paid.ticketIds[0]}/credential`;
    await other(pass, undefined, 404);
    const { credential } = await actor(pass);
    return {
      order: o.id,
      pass,
      credential,
      body: { deviceId, performanceId: id, gate, credential },
      cancel: `/orders/${o.id}/cancellations`,
    };
  }
  const first = await purchase(seats.slice(0, 2));
  await send(blockPath, block, 409);
  const scan = "/gate/scans";
  await send(scan, first.body, 403);
  await actor(scan, first.body, 403);
  await pool.query("insert into gate_grant values($1,$2,$3)", [staff.id, id, gate]);
  if (stadium)
    assert.equal(
      (await send(scan, { ...first.body, credential: cinemaCode })).result,
      "wrong_event",
    );
  else cinemaCode = first.credential;
  await send(scan, { ...first.body, gate: "East" }, 403);
  assert.equal((await send(scan, { ...first.body, credential: randomUUID() })).result, "invalid");
  await pool.query("update performance set starts_at=now()+interval '4 hours' where id=$1", [id]);
  assert.equal((await send(scan, first.body)).result, "outside_window");
  await pool.query("update performance set starts_at=now()+interval '1 hour' where id=$1", [id]);
  const batch = Array.from({ length: 20 }, () => ({
    key: randomUUID(),
    body: { ...first.body, deviceId: randomUUID() },
  }));
  const results = await Promise.all(batch.map((item) => send(scan, item.body, 200, item.key)));
  const won = results.findIndex((r) => r.result === "admit");
  assert.ok(won >= 0);
  assert.equal(results.filter((r) => r.result === "duplicate").length, 19);
  assert.deepEqual(await send(scan, batch[won].body, 200, batch[won].key), results[won]);
  await send(scan, first.body, 409, batch[won].key);
  await actor(first.cancel, { reason: "Changed plans" }, 409);
  await actor(first.pass, undefined, 409);
  const next = await purchase(seats.slice(2, 4));
  await other(next.cancel, { reason: "Guest" }, 404);
  const decline = await actor(next.cancel, { reason: "Changed plans" }, 202);
  assert.equal((await send(scan, next.body)).result, "suspended");
  await send(
    `/ops/refunds/${decline.id}/decision`,
    { decision: "deny", reason: "Requested by mistake" },
    202,
  );
  assert.equal((await actor(next.pass)).credential, next.credential);
  const key = randomUUID();
  const approve = await actor(next.cancel, { reason: "Reschedule" }, 202, key);
  assert.deepEqual(await actor(next.cancel, { reason: "Reschedule" }, 202, key), approve);
  const decision = `/ops/refunds/${approve.id}/decision`;
  await actor(decision, { decision: "approve", reason: "OK" }, 403);
  await send(decision, { decision: "approve", reason: "Eligible" }, 202);
  await send(decision, { decision: "approve", reason: "Again" }, 409);
  assert.equal((await send(scan, next.body)).result, "revoked");
  assert.equal((await actor(`/orders/${next.order}`)).state, "cancelled");
  assert.equal(
    (
      await pool.query("select count(*)::int n from ticket where order_id=$1 and state='revoked'", [
        next.order,
      ])
    ).rows[0].n,
    2,
  );
  const newOwner = await purchase(seats.slice(2, 4));
  assert.equal((await send(scan, next.body)).result, "revoked");
  assert.equal((await send(scan, newOwner.body)).result, "admit");
  await reconcilePayments();
  await pool.query("update sandbox_refund set ready_at=now() where case_id=$1", [approve.id]);
  await reconcilePayments();
  assert.equal((await actor(`/orders/${next.order}`)).refundState, "succeeded");
  const race = await purchase([seats[4]]);
  const [arrival, cancelled] = await Promise.all([
    send(scan, race.body),
    actor(race.cancel, { reason: "Race" }, [202, 409]),
  ]);
  assert.ok(
    (arrival.result === "admit" && cancelled.code === "HTTP_409") ||
      (arrival.result === "suspended" && cancelled.state === "requested"),
  );
  const audit = await pool.query("select * from venue_action where performance_id=$1", [id]);
  assert.ok(audit.rows.some((r) => r.result === "denied_403"));
  assert.ok(!JSON.stringify(audit.rows).includes(first.credential));
  await pool.query("delete from gate_grant where performance_id=$1", [id]);
  await send(scan, batch[won].body, 403, batch[won].key);
  console.log(
    stadium ? "Football" : "Cinema",
    "one admission, 19 duplicates, replay, scoped grants, blocks, denial, revocation, resale and refund passed. Race:",
    arrival.result,
  );
}
try {
  const sign = await ctx.post("/api/staff-auth/sign-in/email", {
    data: { email: staff.email, password: staff.password },
  });
  assert.ok((await sign.json()).twoFactorRedirect);
  const mfa = await ctx.post("/api/staff-auth/two-factor/verify-totp", {
    data: { code: await generate({ secret: staff.secret }) },
  });
  assert.equal(mfa.status(), 200);
  await run(false);
  await run(true);
} finally {
  await ctx.dispose();
  await cleanup(shows, users);
  await pool.query("delete from operator_grant where user_id=$1", [staff.id]);
  await pool.query('delete from "staffUser" where id=$1', [staff.id]);
  await pool.end();
}
