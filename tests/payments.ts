import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { customers, origin } from "../apps/api/src/auth";
import { pool, reconcilePayments, required, transaction } from "../packages/db/src";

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
    status = body ? 201 : 200,
    key: string = randomUUID(),
    method = body ? "POST" : "GET",
  ) => {
    const h = new Headers(headers);
    h.set("origin", origin);
    h.set("content-type", "application/json");
    h.set("idempotency-key", key);
    const r = await fetch(base + path, { method, headers: h, body: JSON.stringify(body) });
    const data = await r.json();
    assert.equal(r.status, status, `${method} ${path} returned ${r.status} ${data.code}`);
    return data;
  };
}
async function notify(attemptId: string, eventId: string = randomUUID(), signed = true) {
  const body = JSON.stringify({ eventId, attemptId });
  const signature = createHmac("sha256", required("AUTH_SECRET"))
    .update("rowhop-sandbox:")
    .update(body)
    .digest("hex");
  const r = await fetch(`${base}/webhooks/sandbox`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-sandbox-signature": signed ? signature : "invalid",
    },
    body,
  });
  assert.equal(r.status, signed ? 200 : 403);
}
const shows: string[] = [];
async function run(stadium: boolean) {
  const show = randomUUID();
  shows.push(show);
  const [a, b] = await Promise.all([buyer(), buyer()]);
  const price = stadium ? 80000 : 35000;
  await pool.query(
    `insert into performance(id,event_id,layout_id,starts_at,sales_close) select $1,event_id,layout_id,now()+interval '3 years',now()+interval '1 day' from performance where layout_id=$2 limit 1`,
    [
      show,
      stadium ? "10000000-0000-4000-8000-000000000040" : "10000000-0000-4000-8000-000000000030",
    ],
  );
  const seats = Array.from({ length: 10 }, () => randomUUID());
  for (const [i, id] of seats.entries())
    await pool.query(
      "insert into performance_seat(performance_id,id,label,price,status) values($1,$2,$3,$4,'available')",
      [show, id, stadium ? `213-9-${18 + i}` : `F${6 + i}`, price],
    );
  async function hold(seatIds: string[], person = a) {
    const q = await person("/quotes", { performanceId: show, seatIds });
    return person("/holds", { quoteId: q.id });
  }
  async function prepare(ids: string[]) {
    const h = await hold(ids);
    const body = { holdId: h.id, acceptedTermsRevision: 1 };
    const order = await a("/orders", body);
    assert.equal(order.totalMinor, price * ids.length);
    assert.equal((await a("/orders", body)).id, order.id);
    return order;
  }
  const ready = (id: string) =>
    pool.query("update sandbox_result set ready_at=now() where attempt_id=$1", [id]);
  const o = await prepare(seats.slice(0, 3));
  const path = `/orders/${o.id}`;
  await b(path, undefined, 404);
  const endpoint = `${path}/attempts`;
  const input = { provider: "sandbox", scenario: "delayed", revision: o.revision };
  const key = randomUUID();
  const first = await a(endpoint, input, 202, key);
  const retries = await Promise.all(Array.from({ length: 12 }, () => a(endpoint, input, 202, key)));
  assert.ok(retries.every((r) => r.id === first.id));
  await a(endpoint, { ...input, scenario: "approve" }, 409, key);
  await a(endpoint, input, 409);
  await a(`/holds/${o.holdId}`, undefined, 409, randomUUID(), "DELETE");
  await notify(first.id, randomUUID(), false);
  await notify(first.id);
  assert.equal((await a(path)).paymentState, "pending");
  await ready(first.id);
  const event = randomUUID();
  await Promise.all(Array.from({ length: 6 }, () => notify(first.id, event)));
  const paid = await a(path);
  assert.equal(paid.state, "confirmed");
  assert.equal(paid.ticketIds.length, 3);
  assert.equal(
    (await pool.query("select * from webhook_receipt where id=$1", [event])).rowCount,
    1,
  );
  assert.equal(
    (await pool.query("select * from payment_attempt where order_id=$1", [o.id])).rowCount,
    1,
  );
  await a(endpoint, input, 410);
  assert.equal((await a("/me/tickets")).length, 3);
  assert.equal((await b("/me/tickets")).length, 0);
  // Another actual settlement, distinct from redelivery of the first callback.
  await pool.query(
    `insert into sandbox_result(attempt_id,reference,merchant,currency,amount,outcome,ready_at)
 select attempt_id,reference,merchant,currency,amount,outcome,now() from sandbox_result where attempt_id=$1`,
    [first.id],
  );
  await notify(first.id);
  assert.deepEqual((await a(path)).ticketIds, paid.ticketIds);
  await reconcilePayments();
  assert.equal((await a(path)).refundState, "pending");
  await pool.query(
    `update sandbox_refund set ready_at=now() where case_id in(select c.id from refund_case c join sandbox_result r on r.id=c.result_id where r.attempt_id=$1)`,
    [first.id],
  );
  await reconcilePayments();
  assert.equal((await a(path)).refundState, "succeeded");
  const retry = await prepare([seats[3]]);
  const retryPath = `/orders/${retry.id}`;
  const declined = await a(`${retryPath}/attempts`, { ...input, scenario: "decline" }, 202);
  await ready(declined.id);
  await reconcilePayments();
  const after = await a(retryPath);
  assert.equal(after.paymentState, "declined");
  await a(`${retryPath}/attempts`, input, 409);
  const next = await a(`${retryPath}/attempts`, { ...input, revision: after.revision }, 202);
  assert.notEqual(next.id, declined.id);
  await ready(next.id);
  await reconcilePayments();
  assert.equal((await a(retryPath)).state, "confirmed");
  const late = await prepare([seats[4]]);
  const old = await a(`/orders/${late.id}/attempts`, input, 202);
  await pool.query("update seat_hold set expires_at=now()-interval '1 second' where id=$1", [
    late.holdId,
  ]);
  const replacement = await hold([seats[4]], b);
  await ready(old.id);
  await notify(old.id);
  await notify(old.id);
  await reconcilePayments();
  const ended = await a(`/orders/${late.id}`);
  assert.equal(ended.state, "expired");
  assert.equal(ended.ticketIds.length, 0);
  assert.equal(
    (
      await pool.query("select hold_id from performance_seat where performance_id=$1 and id=$2", [
        show,
        seats[4],
      ])
    ).rows[0].hold_id,
    replacement.id,
  );
  const failed = await pool.query(
    `update sandbox_refund set outcome='failed',ready_at=now() where case_id in(select c.id from refund_case c join sandbox_result r on r.id=c.result_id where r.attempt_id=$1)`,
    [old.id],
  );
  assert.equal(failed.rowCount, 1);
  await reconcilePayments();
  assert.equal((await a(`/orders/${late.id}`)).refundState, "failed");
  for (const [i, change] of [
    "amount=amount+1",
    "currency='USD'",
    "reference=gen_random_uuid()",
    "merchant='other'",
  ].entries()) {
    const order = await prepare([seats[5 + i]]);
    const ref = await a(`/orders/${order.id}/attempts`, input, 202);
    await pool.query(`update sandbox_result set ready_at=now(),${change} where attempt_id=$1`, [
      ref.id,
    ]);
    await notify(ref.id);
    const review = await a(`/orders/${order.id}`);
    assert.equal(review.paymentState, "review");
    assert.equal(review.ticketIds.length, 0);
    await a(`/orders/${order.id}/attempts`, { ...input, revision: review.revision }, 409);
  }
  console.log(
    stadium ? "Stadium" : "Cinema",
    "replay, duplicate charge, late success, decline, retry, missing callback, mismatches and refunds passed",
  );
}
try {
  await run(false);
  await run(true);
} finally {
  await transaction(async (db) => {
    const orders =
      "select o.id from booking_order o join seat_hold h on h.id=o.hold_id where h.performance_id=any($1)";
    const attempts = `select id from payment_attempt where order_id in (${orders})`;
    const results = `select id from sandbox_result where attempt_id in (${attempts})`;
    const clean = async (table: string, filter: string) =>
      db.query(`delete from ${table} where ${filter}`, [shows]);
    await clean(
      "sandbox_refund",
      `case_id in (select id from refund_case where result_id in (${results}))`,
    );
    await clean("refund_case", `result_id in (${results})`);
    for (const table of ["webhook_receipt", "sandbox_result"])
      await clean(table, `attempt_id in (${attempts})`);
    for (const table of ["checkout_command", "payment_attempt", "ticket"])
      await clean(table, `order_id in (${orders})`);
    await clean("outbox_event", `resource_id in (${orders}) or resource_id=any($1)`);
    await clean("booking_order", `id in (${orders})`);
    for (const table of ["performance_seat", "seat_hold", "quote"])
      await clean(table, "performance_id=any($1)");
    await clean("performance", "id=any($1)");
    await db.query('delete from "user" where id=any($1)', [users]);
  });
  await pool.end();
}
