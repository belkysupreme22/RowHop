import { pool, required } from "./index";

if (
  required("ROWHOP_ENV") !== "sandbox" ||
  new URL(required("DATABASE_URL")).hostname !== "127.0.0.1"
)
  throw Error("Local sandbox only");

// Group each independent source by order before joining so retries and multi-seat
// purchases cannot multiply either the ticket count or the money totals.
try {
  const { rows } = await pool.query(`
with ledger as (
 select a.order_id,
 count(*) filter(where r.processed_at is null) as outstanding,
 coalesce(sum(r.amount) filter(where r.outcome='success' and r.ready_at<=now()
   and r.merchant='rowhop-sandbox' and r.currency='ETB' and r.reference=a.id),0) gross,
 coalesce(sum(r.amount) filter(where c.state='succeeded'),0) refunded,
 count(*) filter(where c.state in ('requested','pending','failed')) open_cases,
 min(a.created_at) filter(where a.state='pending') pending_since
 from payment_attempt a join sandbox_result r on r.attempt_id=a.id
 left join refund_case c on c.result_id=r.id group by a.order_id
), issued as (
 select order_id,count(*) n from ticket group by order_id
)
select o.id as "orderId",h.state as hold,
 case when h.state='consumed' and cancelled.id is null then o.total else 0 end as "appliedMinor",
 l.gross as "providerMinor",l.refunded as "refundedMinor",l.open_cases as "openCases",
 l.outstanding,coalesce(i.n,0) tickets,
 case when h.state='consumed' and coalesce(i.n,0)<>jsonb_array_length(q.lines) then 'ticket mismatch'
      when h.state<>'consumed' and i.n>0 then 'unexpected ticket'
      when l.open_cases>0 then 'review case'
      when l.pending_since<now()-interval '1 minute' then 'aged payment'
      when l.outstanding>0 then 'checking'
      when l.gross-l.refunded<>case when h.state='consumed' and cancelled.id is null then o.total else 0 end then 'amount mismatch'
      else 'balanced' end as result
from booking_order o join seat_hold h on h.id=o.hold_id join quote q on q.id=h.quote_id
join ledger l on l.order_id=o.id left join issued i on i.order_id=o.id
left join cancellation cancelled on cancelled.order_id=o.id and cancelled.state='approved'
order by o.created_at desc`);
  console.table(rows);
  const cases =
    await pool.query(`select c.id as "caseId",a.order_id as "orderId",c.reason,c.state,c.updated_at as "updatedAt"
from refund_case c join sandbox_result r on r.id=c.result_id join payment_attempt a on a.id=r.attempt_id
where c.state<>'succeeded' order by c.updated_at`);
  if (cases.rowCount) console.table(cases.rows);
  console.log("Orders with attempts", rows.length, "Open cases", cases.rowCount);
} finally {
  await pool.end();
}
