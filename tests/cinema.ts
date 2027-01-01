import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { customers, origin } from "../apps/api/src/auth";
import { pool, transaction } from "../packages/db/src";
import { observe, report } from "./seat-burst";

assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.equal(new URL(origin).hostname, "127.0.0.1");
const { test } = await betterAuth({ ...customers.options, plugins: [testUtils()] }).$context;
const show = randomUUID(),
  users: string[] = [];
const base = `${origin}/api/v1`;
const stadium = process.argv.includes("--stadium");
const path = `/performances/${show}/inventory`;
const inventory = async () => {
  const summary = await (await fetch(base + path)).json();
  if (!stadium) return summary;
  assert.equal(summary.seats.length, 0);
  assert.equal(summary.sections.length, 40);
  const south = summary.sections.find((s: { label: string }) => s.label === "213");
  assert.equal(south.fromMinor, 80000);
  return (await fetch(`${base + path}?sectionId=${south.id}`)).json();
};
async function buyer() {
  const user = await test.saveUser(
    test.createUser({ email: `${randomUUID()}@example.com`, emailVerified: true }),
  );
  users.push(user.id);
  const { headers } = await test.login({ userId: user.id });
  return async (
    route: string,
    body?: object,
    key = randomUUID(),
    method = body ? "POST" : "GET",
  ) => {
    const h = new Headers(headers);
    h.set("origin", origin);
    h.set("idempotency-key", key);
    h.set("content-type", "application/json");
    const r = await fetch(base + route, {
      method,
      headers: h,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    return { status: r.status, data: r.status === 204 ? null : await r.json() };
  };
}
try {
  await transaction(async (db) => {
    await db.query(
      `insert into performance(id,event_id,layout_id,starts_at,sales_close)
select $1,event_id,layout_id,now()+interval '1 year',now()+interval '1 day' from performance where sales_close>now() and layout_id=$2 limit 1`,
      [
        show,
        stadium ? "10000000-0000-4000-8000-000000000040" : "10000000-0000-4000-8000-000000000030",
      ],
    );
    await db.query(
      `insert into performance_seat(performance_id,id,label,price,status,section_id)
select $1,id,label,price,'available',section_id from performance_seat where performance_id=(select p.id from performance p where p.layout_id=(select layout_id from performance where id=$1) and p.id<>$1 and exists(select 1 from performance_seat src where src.performance_id=p.id) limit 1)`,
      [show],
    );
  });
  const snapshot = await inventory();
  assert.equal(snapshot.seats.length, stadium ? 612 : 160);
  const seats = (stadium ? snapshot.seats.slice(289, 292) : snapshot.seats.slice(86, 89)).map(
    (s: { id: string }) => s.id,
  );
  const clients = await Promise.all(Array.from({ length: 100 }, buyer));
  const price = (i: number, seatIds = seats) =>
    clients[i]("/quotes", { performanceId: show, seatIds });
  const quotes = await Promise.all(clients.map((_, i) => price(i)));
  assert.equal(
    quotes.filter((q) => q.status === 201 && q.data.totalMinor === (stadium ? 240000 : 105000))
      .length,
    100,
  );
  const keys = clients.map(() => randomUUID());
  const run = (i: number) => clients[i]("/holds", { quoteId: quotes[i].data.id }, keys[i]);
  const burst = process.argv.includes("--burst");
  const observers = Array.from({ length: burst ? 25 : 0 }, () => observe(base, show, inventory));
  const start = performance.now();
  const elapsed: number[] = [];
  const [attempts, updates] = await Promise.all([
    Promise.all(
      clients.map(async (_, i) => {
        const result = await run(i);
        elapsed.push(performance.now() - start);
        return result;
      }),
    ),
    Promise.all(observers),
  ]);
  if (burst) {
    report("hold response", elapsed);
    const p95 = report(
      "hold to refreshed inventory",
      updates.map((time) => time - start),
    );
    assert.ok(p95 <= 2000, "Seat updates exceeded the two-second p95 budget");
  }
  const winners = attempts.filter((a) => a.status === 201);
  const conflicts = attempts.filter((a) => a.status === 409 && a.data.conflicts?.length === 3);
  console.log(
    "100 simultaneous holds",
    winners.length,
    "won",
    conflicts.length,
    "conflicts",
    Math.round(Math.max(...elapsed)),
    "ms",
  );
  assert.equal(winners.length, 1);
  assert.equal(conflicts.length, 99);
  const winner = attempts.indexOf(winners[0]),
    other = (winner + 1) % 100;
  const hold = winners[0].data;
  assert.equal((await run(winner)).data.id, hold.id);
  assert.equal((await clients[other](`/holds/${hold.id}`)).status, 404);
  assert.equal(
    (await clients[other](`/holds/${hold.id}`, undefined, randomUUID(), "DELETE")).status,
    404,
  );
  assert.equal((await price(other, [seats[0], snapshot.seats[90].id])).status, 409);
  assert.equal(
    (await inventory()).seats.filter((s: { status: string }) => s.status === "held").length,
    3,
  );
  await pool.query("update seat_hold set expires_at=now()-interval '1 second' where id=$1", [
    hold.id,
  ]);
  const next = await run(other);
  assert.equal(next.status, 201);
  await clients[winner](`/holds/${hold.id}`, undefined, randomUUID(), "DELETE");
  assert.equal((await clients[other](`/holds/${next.data.id}`)).data.state, "active");
  await pool.query("update seat_hold set expires_at=now()-interval '1 second' where id=$1", [
    next.data.id,
  ]);
  for (let i = 0; i < 20 && (await inventory()).revision < 4; i++) await wait(500);
  const final = await inventory();
  assert.equal(final.revision, 4);
  assert.ok(final.seats.every((s: { status: string }) => s.status === "available"));
  await pool.query("update quote set expires_at=now()-interval '1 second' where id=$1", [
    quotes[(other + 1) % 100].data.id,
  ]);
  assert.equal((await run((other + 1) % 100)).status, 410);
  console.log(
    "Ownership, partial conflict, replay, takeover, stale release, worker expiry and stale quote passed",
  );
} finally {
  await transaction(async (db) => {
    await db.query("delete from performance_seat where performance_id=$1", [show]);
    await db.query("delete from seat_hold where performance_id=$1", [show]);
    await db.query("delete from quote where performance_id=$1", [show]);
    await db.query("delete from performance where id=$1", [show]);
    await db.query("delete from outbox_event where resource_id=$1", [show]);
    await db.query('delete from "user" where id=any($1)', [users]);
  });
  await pool.end();
}
