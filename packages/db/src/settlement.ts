import type { PoolClient } from "pg";
import { expireLocked, lockShow, publishChange } from "./availability";
import { pool, transaction } from "./index";

export const merchant = "rowhop-sandbox";
type Result = {
  id: string;
  attempt_id: string;
  reference: string;
  amount: number;
  merchant: string;
  currency: string;
  outcome: string;
};
type Line = { seatId: string; priceMinor: number };

async function sell(db: PoolClient, orderId: string, holdId: string, show: string, lines: Line[]) {
  const seats = await db.query(
    `select id,price from performance_seat where performance_id=$1 and hold_id=$2 and status='held' order by id for update`,
    [show, holdId],
  );
  if (
    seats.rows.length !== lines.length ||
    lines.some(
      (line) => !seats.rows.some((s) => s.id === line.seatId && s.price === line.priceMinor),
    )
  )
    return false;
  // This is the final deadline check, after waiting for all locks.
  const held = await db.query(
    "update seat_hold set state='consumed' where id=$1 and state='active' and expires_at>clock_timestamp()",
    [holdId],
  );
  if (!held.rowCount) return false;
  const issued = await db.query(
    `insert into ticket(order_id,performance_id,seat_id,holder)
 select $1,i.performance_id,i.id,coalesce(m.user_id,h.actor) from performance_seat i
 join seat_hold h on h.id=i.hold_id join quote q on q.id=h.quote_id
 left join participant m on m.plan_id=q.plan_id and m.seat_id=i.id and m.revoked_at is null
 where i.hold_id=$2 and i.performance_id=$3`,
    [orderId, holdId, show],
  );
  if (issued.rowCount !== lines.length) throw Error("Incomplete ticket issue");
  await db.query(
    "update performance_seat set status='sold',hold_id=null where performance_id=$1 and hold_id=$2",
    [show, holdId],
  );
  await publishChange(db, show);
  return true;
}

// The callback only wakes this verifier. Settlement always reads the provider ledger.
export async function settle(resultId: string) {
  return transaction(async (db) => {
    const context = (
      await db.query(
        `select q.plan_id,h.performance_id,o.id from sandbox_result r
 join payment_attempt a on a.id=r.attempt_id join booking_order o on o.id=a.order_id
 join seat_hold h on h.id=o.hold_id join quote q on q.id=h.quote_id
 where r.id=$1 and r.processed_at is null and r.ready_at<=clock_timestamp()`,
        [resultId],
      )
    ).rows[0];
    if (!context) return;
    if (context.plan_id)
      await db.query("select id from plan where id=$1 for update", [context.plan_id]);
    const show = await lockShow(db, context.performance_id);
    await expireLocked(db, show.id);
    const r = (
      await db.query<Result>(
        "select * from sandbox_result where id=$1 and processed_at is null and ready_at<=clock_timestamp() for update",
        [resultId],
      )
    ).rows[0];
    if (!r) return;
    const o = (
      await db.query(
        `select o.*,h.state as hold_state,q.lines,q.terms,a.state as attempt_state from booking_order o
 join payment_attempt a on a.order_id=o.id join seat_hold h on h.id=o.hold_id join quote q on q.id=h.quote_id
 where o.id=$1 and a.id=$2 for update of o,a,h`,
        [context.id, r.attempt_id],
      )
    ).rows[0];
    const matches =
      r.merchant === merchant &&
      r.currency === "ETB" &&
      r.reference === r.attempt_id &&
      r.amount === o.total;
    let state = o.attempt_state;
    let reason = "";
    if (!matches) reason = "mismatch";
    else if (r.outcome === "decline") {
      if (state === "pending") state = "declined";
    } else if (o.hold_state === "consumed") reason = "duplicate";
    else if (
      state !== "pending" ||
      o.hold_state !== "active" ||
      show.status !== "open" ||
      show.terms !== o.terms
    )
      reason = "late";
    else if (await sell(db, o.id, o.hold_id, show.id, o.lines)) state = "verified";
    else reason = "lost_seats";
    if (reason) {
      await db.query(
        "insert into refund_case(result_id,reason) values($1,$2) on conflict(result_id) do nothing",
        [r.id, reason],
      );
      if (state !== "verified") state = "review";
    }
    await db.query("update payment_attempt set state=$2 where id=$1", [r.attempt_id, state]);
    await db.query("update sandbox_result set processed_at=clock_timestamp() where id=$1", [r.id]);
    await db.query(
      `with changed as (update booking_order set revision=revision+1 where id=$1 returning revision)
 insert into outbox_event(topic,resource_id,revision,payload) select 'order',$1,revision,jsonb_build_object('kind',$2::text) from changed`,
      [o.id, reason || state],
    );
    if (context.plan_id && state === "verified" && !reason)
      await db.query("update plan set version=version+1 where id=$1", [context.plan_id]);
  });
}
export async function reconcilePayments() {
  const due = await pool.query(
    "select id from sandbox_result where processed_at is null and ready_at<=now() order by ready_at limit 50",
  );
  for (const row of due.rows) await settle(row.id);
  await transaction(async (db) => {
    // Mismatches require human review. Only verified surplus charges can be refunded automatically.
    await db.query(`insert into sandbox_refund(case_id,amount,ready_at)
 select c.id,r.amount,now()+interval '5 seconds' from refund_case c join sandbox_result r on r.id=c.result_id
 where c.state='requested' and c.reason<>'mismatch' on conflict(case_id) do nothing`);
    const changed = await db.query(`update refund_case c set updated_at=now(),state=case
 when s.ready_at>now() then 'pending'
 when s.outcome='succeeded' and s.amount=r.amount then 'succeeded' else 'failed' end
 from sandbox_refund s,sandbox_result r where c.id=s.case_id and c.result_id=r.id and c.reason<>'mismatch'
 and (c.state='requested' or (c.state='pending' and s.ready_at<=now())) returning r.attempt_id`);
    for (const { attempt_id } of changed.rows)
      await db.query(
        `update booking_order set revision=revision+1 where id=(select order_id from payment_attempt where id=$1)`,
        [attempt_id],
      );
  });
}
