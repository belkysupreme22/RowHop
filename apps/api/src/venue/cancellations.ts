import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { lockShow, publishChange } from "@rowhop/db";
import type { Request } from "express";
import { valid } from "../plans";
import { command, type DB, reason, scope } from "./access";

async function lock(db: DB, orderId: string, actor?: string) {
  const o = (
    await db.query(
      `select o.total,h.actor,h.performance_id,q.plan_id,q.terms,jsonb_array_length(q.lines) count
 from booking_order o join seat_hold h on h.id=o.hold_id join quote q on q.id=h.quote_id
 where o.id=$1 and h.state='consumed'`,
      [orderId],
    )
  ).rows[0];
  if (!o || (actor && o.actor !== actor)) throw new NotFoundException();
  if (o.plan_id) await db.query("select id from plan where id=$1 for update", [o.plan_id]);
  await lockShow(db, o.performance_id);
  await db.query("select id from booking_order where id=$1 for update", [orderId]);
  const passes = await db.query(
    "select id,state from ticket where order_id=$1 order by id for update",
    [orderId],
  );
  if (passes.rowCount !== o.count) throw new ConflictException();
  return { ...o, states: passes.rows.map((r) => r.state) as string[] };
}
async function publish(db: DB, id: string, state: string) {
  await db.query(
    `with changed as (update booking_order set revision=revision+1 where id=$1 returning revision)
 insert into outbox_event(topic,resource_id,revision,payload) select 'order',$1,revision,jsonb_build_object('kind',$2::text) from changed`,
    [id, state],
  );
}
export function cancel(req: Request, id: string) {
  return command(req, "cancel", async (db, actor, audit) => {
    const orderId = valid(id);
    const o = await lock(db, orderId, actor);
    audit.show = o.performance_id;
    audit.reason = reason(req.body?.reason);
    const eligible = await db.query(
      "select 1 from performance where id=$1 and starts_at>clock_timestamp()",
      [o.performance_id],
    );
    if (!eligible.rowCount || o.terms !== 1 || o.states.some((s: string) => s !== "valid"))
      throw new ConflictException();
    const request = await db.query(
      "insert into cancellation(order_id,reason) values($1,$2) returning id",
      [id, audit.reason],
    );
    await db.query("update ticket set state='suspended' where order_id=$1", [id]);
    await publish(db, id, "suspended");
    return {
      result: "suspended",
      response: { id: request.rows[0].id, orderId, state: "requested", amountMinor: o.total },
    };
  });
}
export function decide(req: Request, id: string) {
  return command(req, "decision", async (db, actor, audit) => {
    const request = (
      await db.query(
        `select c.order_id,h.performance_id from cancellation c join booking_order o on o.id=c.order_id join seat_hold h on h.id=o.hold_id where c.id=$1`,
        [valid(id)],
      )
    ).rows[0];
    if (!request) throw new NotFoundException();
    audit.show = request.performance_id;
    await scope(db, actor, request.performance_id);
    const orderId = request.order_id;
    const o = await lock(db, orderId);
    const approve = req.body?.decision === "approve";
    if (!approve && req.body?.decision !== "deny") throw new BadRequestException();
    audit.reason = reason(req.body.reason);
    const state = approve ? "approved" : "denied";
    const changed = await db.query(
      "update cancellation set state=$2,decided_at=now() where id=$1 and state='requested'",
      [id, state],
    );
    if (!changed.rowCount || o.states.some((s: string) => s !== "suspended"))
      throw new ConflictException();
    await db.query("update ticket set state=$2 where order_id=$1", [
      orderId,
      approve ? "revoked" : "valid",
    ]);
    if (approve) {
      // Only the applied charge is eligible. Surplus charges already have their own refund case.
      const refund = await db.query(
        `insert into refund_case(id,result_id,reason)
 select $1,r.id,'cancellation' from sandbox_result r join payment_attempt a on a.id=r.attempt_id
 where a.order_id=$2 and a.state='verified' and r.outcome='success' and r.processed_at is not null
 and not exists(select 1 from refund_case c where c.result_id=r.id)`,
        [id, orderId],
      );
      if (refund.rowCount !== 1) throw new ConflictException();
      const released = await db.query(
        `update performance_seat i set status=case when p.sales_close>clock_timestamp() and p.status='open' then 'available' else 'blocked' end
 from ticket t join performance p on t.performance_id=p.id where t.order_id=$1 and i.performance_id=t.performance_id and i.id=t.seat_id and i.status='sold'`,
        [orderId],
      );
      if (released.rowCount !== o.count) throw new ConflictException();
      if (o.plan_id)
        await db.query("update plan set cancelled_at=now(),version=version+1 where id=$1", [
          o.plan_id,
        ]);
      await publishChange(db, o.performance_id);
    }
    await publish(db, orderId, state);
    return { result: state, response: { id, orderId, state, amountMinor: o.total } };
  });
}
