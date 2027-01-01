import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";
import { expireLocked, lockShow, merchant, pool, transaction } from "@rowhop/db";
import { valid } from "./plans";

type DB = Parameters<Parameters<typeof transaction>[0]>[0];

const projection = `select o.id,h.performance_id "performanceId",h.id "holdId",o.revision,'ETB' currency,o.total "totalMinor",0 "feeMinor",
 e.title "eventTitle",s.starts_at "startsAt",h.expires_at "expiresAt",clock_timestamp() "serverTime",q.lines,
 case when exists(select 1 from cancellation c where c.order_id=o.id and c.state='approved') then 'cancelled'
 when exists(select 1 from cancellation c where c.order_id=o.id and c.state='requested') then 'cancellation_pending'
 when h.state='consumed' then 'confirmed' when h.state='released' then 'cancelled'
 when h.state='expired' or h.expires_at<=clock_timestamp() then 'expired' else 'awaiting_payment' end state,
 coalesce((select a.state from payment_attempt a where a.order_id=o.id order by case a.state when 'verified' then 0 when 'pending' then 1 when 'review' then 2 else 3 end limit 1),'none') "paymentState",
 coalesce((select c.state from refund_case c join sandbox_result r on r.id=c.result_id join payment_attempt a on a.id=r.attempt_id
 where a.order_id=o.id order by case c.state when 'failed' then 0 when 'requested' then 1 when 'pending' then 2 else 3 end limit 1),'none') "refundState",
 (select state from cancellation c where c.order_id=o.id order by created_at desc limit 1) "cancellationState",
 array(select t.id from ticket t where t.order_id=o.id order by t.seat_id) "ticketIds"
 from booking_order o join seat_hold h on h.id=o.hold_id join quote q on q.id=h.quote_id
 join performance s on s.id=h.performance_id join event e on e.id=s.event_id where h.actor=$1`;
export async function listOrders(actor: string) {
  return (await pool.query(`${projection} order by o.created_at desc limit 50`, [actor])).rows;
}
export async function order(actor: string, id: string, db: Pick<DB, "query"> = pool) {
  const r = await db.query(`${projection} and o.id=$2`, [actor, valid(id)]);
  if (!r.rowCount) throw new NotFoundException();
  return r.rows[0];
}
export async function attempt(
  actor: string,
  id: string,
  attemptId: string,
  db: Pick<DB, "query"> = pool,
) {
  const r = await db.query(
    `select a.id,a.order_id "orderId",a.state from payment_attempt a join booking_order o on o.id=a.order_id
 join seat_hold h on h.id=o.hold_id where h.actor=$1 and o.id=$2 and a.id=$3`,
    [actor, valid(id), valid(attemptId)],
  );
  if (!r.rowCount) throw new NotFoundException();
  return r.rows[0];
}
async function replay(db: DB, actor: string, key: string, payload: string) {
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [actor + valid(key)]);
  const row = (
    await db.query("select * from checkout_command where actor=$1 and key=$2", [actor, key])
  ).rows[0];
  if (row && row.payload !== payload) throw new ConflictException("KEY_REUSED");
  return row;
}
async function lock(db: DB, actor: string, holdId: string) {
  const context = (
    await db.query(
      `select h.performance_id,q.plan_id from seat_hold h join quote q on q.id=h.quote_id where h.id=$1 and h.actor=$2`,
      [holdId, actor],
    )
  ).rows[0];
  if (!context) throw new NotFoundException();
  if (context.plan_id)
    await db.query("select id from plan where id=$1 for update", [context.plan_id]);
  const show = await lockShow(db, context.performance_id);
  await expireLocked(db, show.id);
  const held = (
    await db.query(
      `select q.terms,q.lines,h.state='active' and h.expires_at>clock_timestamp() as active,
 (select sum(price)::int from performance_seat where hold_id=h.id) total,
 (select count(*)::int from performance_seat where hold_id=h.id) n
 from seat_hold h join quote q on q.id=h.quote_id where h.id=$1 for update of h`,
      [holdId],
    )
  ).rows[0];
  if (!held.active || show.status !== "open") throw new GoneException();
  if (
    held.terms !== show.terms ||
    held.n !== held.lines.length ||
    held.total !==
      held.lines.reduce((sum: number, line: { priceMinor: number }) => sum + line.priceMinor, 0)
  )
    throw new ConflictException();
  return held;
}
export function createOrder(
  actor: string,
  key: string,
  body: { holdId: string; acceptedTermsRevision: number },
) {
  const hold = valid(body?.holdId);
  if (!Number.isInteger(body.acceptedTermsRevision) || Object.keys(body).length !== 2)
    throw new BadRequestException();
  const payload = JSON.stringify(["order", hold, body.acceptedTermsRevision]);
  return transaction(async (db) => {
    const prior = await replay(db, actor, key, payload);
    if (prior) return order(actor, prior.order_id, db);
    const held = await lock(db, actor, hold);
    if (body.acceptedTermsRevision !== held.terms) throw new ConflictException();
    const result = await db.query(
      "insert into booking_order(hold_id,total) values($1,$2) on conflict(hold_id) do update set hold_id=excluded.hold_id returning id",
      [hold, held.total],
    );
    const id = result.rows[0].id;
    await db.query("insert into checkout_command(actor,key,payload,order_id) values($1,$2,$3,$4)", [
      actor,
      key,
      payload,
      id,
    ]);
    return order(actor, id, db);
  });
}
export function begin(
  actor: string,
  key: string,
  id: string,
  body: { scenario: string; provider: string; revision: number },
) {
  if (
    body?.provider !== "sandbox" ||
    !["approve", "decline", "delayed", "mismatch"].includes(body.scenario) ||
    !Number.isInteger(body.revision) ||
    Object.keys(body).length !== 3
  )
    throw new BadRequestException();
  const payload = JSON.stringify(["attempt", valid(id), body.revision, body.scenario]);
  return transaction(async (db) => {
    const prior = await replay(db, actor, key, payload);
    if (prior) return attempt(actor, id, prior.attempt_id, db);
    const initial = await order(actor, id, db);
    await lock(db, actor, initial.holdId);
    const current = await order(actor, id, db);
    if (
      current.revision !== body.revision ||
      !["none", "declined"].includes(current.paymentState) ||
      current.refundState !== "none"
    )
      throw new ConflictException();
    const ref = (
      await db.query("insert into payment_attempt(order_id) values($1) returning id", [id])
    ).rows[0].id;
    await db.query(
      "insert into checkout_command(actor,key,payload,order_id,attempt_id) values($1,$2,$3,$4,$5)",
      [actor, key, payload, id, ref],
    );
    await db.query("update booking_order set revision=revision+1 where id=$1", [id]);
    // Simulator only. There is no external network call inside the transaction.
    await db.query(
      `insert into sandbox_result(attempt_id,reference,merchant,currency,amount,outcome,ready_at)
 values($1,$1,$2,'ETB',$3,$4,clock_timestamp()+$5*interval '1 second')`,
      [
        ref,
        merchant,
        current.totalMinor + (body.scenario === "mismatch" ? 1 : 0),
        body.scenario === "decline" ? "decline" : "success",
        body.scenario === "delayed" ? 12 : 1,
      ],
    );
    return attempt(actor, id, ref, db);
  });
}
export async function tickets(actor: string) {
  return (
    await pool.query(
      `select t.id,t.performance_id "performanceId",t.seat_id "seatId",i.label,e.title "eventTitle",
 case when e.kind='football' then 'Addis Arena' else 'Screen One' end "venueName",p.starts_at "startsAt",t.state
 from ticket t join performance p on p.id=t.performance_id join event e on e.id=p.event_id
 join performance_seat i on i.performance_id=t.performance_id and i.id=t.seat_id where t.holder=$1 order by p.starts_at,i.id`,
      [actor],
    )
  ).rows;
}
