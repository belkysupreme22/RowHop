import assert from "node:assert/strict";
import { transaction } from "../packages/db/src";
export async function cleanup(shows: string[], users: string[]) {
  assert.equal(process.env.ROWHOP_ENV, "sandbox");
  assert.equal(new URL(process.env.ORIGIN ?? "").hostname, "127.0.0.1");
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
    await clean("cancellation", `order_id in (${orders})`);
    await clean("gate_grant", "performance_id=any($1)");
    await clean("venue_action", "performance_id=any($1)");
    await clean("booking_order", `id in (${orders})`);
    for (const table of ["performance_seat", "seat_hold", "quote"])
      await clean(table, "performance_id=any($1)");
    await clean(
      "claim_receipt",
      "member_id in (select id from participant where plan_id in (select id from plan where performance_id=any($1)))",
    );
    await clean("group_command", "plan_id in (select id from plan where performance_id=any($1))");
    await clean("participant", "plan_id in (select id from plan where performance_id=any($1))");
    await clean("plan", "performance_id=any($1)");
    await clean("performance", "id=any($1)");
    await db.query('delete from "user" where id=any($1)', [users]);
  });
}
