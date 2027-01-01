import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
} from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { expireLocked, lockShow, pool, publishChange, transaction } from "@rowhop/db";
import { uuid } from "@rowhop/domain";
import { checkGroup } from "./plans";

type DB = Parameters<Parameters<typeof transaction>[0]>[0];
type Line = Model["Quote"]["lines"][number];
function quoteView(q: {
  id: string;
  performance_id: string;
  lines: Line[];
  terms: number;
  expires_at: Date;
}): Model["Quote"] {
  return {
    id: q.id,
    performanceId: q.performance_id,
    lines: q.lines,
    termsRevision: q.terms,
    expiresAt: q.expires_at.toISOString(),
    currency: "ETB",
    feeMinor: 0,
    totalMinor: q.lines.reduce((sum, l) => sum + l.priceMinor, 0),
  };
}
const holdsSql = `select h.id,h.performance_id as "performanceId",q.lines,q.terms as "termsRevision",(select id from booking_order where hold_id=h.id) as "orderId",h.quote_id as "quoteId",h.expires_at as "expiresAt",clock_timestamp() as "serverTime",
case when h.state='active' and h.expires_at<=clock_timestamp() then 'expired' else h.state end as state,
jsonb_path_query_array(q.lines,'$[*].seatId') as "seatIds"
from seat_hold h join quote q on h.quote_id=q.id where h.actor=$1`;
export async function activeHolds(actor: string) {
  return (
    await pool.query(
      `${holdsSql} and h.state='active' and h.expires_at>clock_timestamp() order by h.expires_at`,
      [actor],
    )
  ).rows;
}
export async function getHold(actor: string, id: string, db: Pick<DB, "query"> = pool) {
  const row = (await db.query(`${holdsSql} and h.id=$2`, [actor, id])).rows[0];
  if (!row) throw new NotFoundException();
  return row;
}
async function command(db: DB, actor: string, key: string, action: string) {
  if (!uuid.test(key)) throw new BadRequestException();
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
    actor + action + key.toLowerCase(),
  ]);
}
async function available(db: DB, id: string, ids: string[]) {
  const { rows } = await db.query<Line>(
    `select id as "seatId",label,price as "priceMinor" from performance_seat
where performance_id=$1 and id=any($2::uuid[]) and status='available' order by id for update`,
    [id, ids],
  );
  const conflicts = ids.filter((seat) => !rows.some((row) => row.seatId === seat));
  if (conflicts.length)
    throw new ConflictException({
      code: "SEAT_CONFLICT",
      conflicts,
      refreshPath: `/api/v1/performances/${id}/inventory`,
    });
  return rows;
}
function same(a: Line[], b: Line[]) {
  return (
    a.length === b.length &&
    a.every((line, i) => line.seatId === b[i].seatId && line.priceMinor === b[i].priceMinor)
  );
}
export function quote(actor: string, key: string, body: Model["QuoteRequest"]) {
  const { performanceId: id, seatIds } = body ?? {};
  if (
    !uuid.test(id) ||
    !Array.isArray(seatIds) ||
    !seatIds.length ||
    seatIds.length > 6 ||
    seatIds.some((s) => typeof s !== "string" || !uuid.test(s)) ||
    (body.planId === undefined
      ? Object.keys(body).length !== 2
      : !uuid.test(body.planId) ||
        !Number.isInteger(body.planVersion) ||
        Object.keys(body).length !== 4)
  )
    throw new BadRequestException();
  const ids = seatIds.map((s) => s.toLowerCase()).sort();
  if (new Set(ids).size !== ids.length) throw new BadRequestException();
  return transaction(async (db) => {
    await command(db, actor, key, "quote");
    const prior = (await db.query("select * from quote where actor=$1 and key=$2", [actor, key]))
      .rows[0];
    if (prior) {
      if (
        prior.performance_id !== id ||
        prior.plan_id !== (body.planId ?? null) ||
        prior.plan_version !== (body.planVersion ?? null) ||
        prior.lines.map((l: Line) => l.seatId).join() !== ids.join()
      )
        throw new ConflictException("KEY_REUSED");
      return quoteView(prior);
    }
    if (body.planId) await checkGroup(db, actor, body.planId, Number(body.planVersion), id, ids);
    const show = await lockShow(db, id);
    if (!show) throw new NotFoundException();
    await expireLocked(db, id);
    const lines = await available(db, id, ids);
    const q = await db.query(
      `insert into quote(actor,key,performance_id,lines,terms,expires_at,plan_id,plan_version)
select $1,$2,id,$4,terms,least(sales_close,clock_timestamp()+interval '60 seconds'),$5,$6 from performance
where id=$3 and status='open' and sales_close>clock_timestamp() returning *`,
      [actor, key, id, JSON.stringify(lines), body.planId, body.planVersion],
    );
    if (!q.rowCount) throw new GoneException();
    return quoteView(q.rows[0]);
  });
}
export function reserve(actor: string, key: string, quoteId: string) {
  return transaction(async (db) => {
    await command(db, actor, key, "hold");
    const prior = (
      await db.query("select id,quote_id from seat_hold where actor=$1 and key=$2", [actor, key])
    ).rows[0];
    if (prior) {
      if (prior.quote_id !== quoteId) throw new ConflictException("KEY_REUSED");
      return getHold(actor, prior.id, db);
    }
    const q = (await db.query("select * from quote where id=$1 and actor=$2", [quoteId, actor]))
      .rows[0];
    if (!q) throw new NotFoundException();
    const id = q.performance_id;
    if (q.plan_id)
      await checkGroup(
        db,
        actor,
        q.plan_id,
        q.plan_version,
        id,
        q.lines.map((l: Line) => l.seatId),
      );
    const show = await lockShow(db, id);
    if (show.terms !== q.terms) throw new ConflictException();
    await expireLocked(db, id);
    const ids = q.lines.map((l: Line) => l.seatId);
    if (!same(q.lines, await available(db, id, ids))) throw new ConflictException();
    const result = await db.query(
      `insert into seat_hold(actor,key,quote_id,performance_id,expires_at)
select $1,$2,q.id,p.id,least(p.sales_close,clock_timestamp()+interval '5 minutes')
from quote q join performance p on p.id=q.performance_id where q.id=$3 and q.expires_at>clock_timestamp() and p.status='open' and p.sales_close>clock_timestamp()
on conflict(quote_id) do nothing returning id`,
      [actor, key, quoteId],
    );
    if (!result.rowCount) throw new GoneException();
    const holdId = result.rows[0].id;
    if (q.plan_id) await db.query("update plan set version=version+1 where id=$1", [q.plan_id]);
    await db.query(
      "update performance_seat set status='held',hold_id=$3 where performance_id=$1 and id=any($2::uuid[])",
      [id, ids, holdId],
    );
    await publishChange(db, id);
    return getHold(actor, holdId, db);
  });
}
export function release(actor: string, key: string, holdId: string) {
  return transaction(async (db) => {
    await command(db, actor, key, "release");
    const prior = await db.query("select id from seat_hold where actor=$1 and release_key=$2", [
      actor,
      key,
    ]);
    if (prior.rowCount && prior.rows[0].id !== holdId) throw new ConflictException("KEY_REUSED");
    const h = (
      await db.query("select performance_id from seat_hold where id=$1 and actor=$2", [
        holdId,
        actor,
      ])
    ).rows[0];
    if (!h) throw new NotFoundException();
    await lockShow(db, h.performance_id);
    await expireLocked(db, h.performance_id);
    const processing = await db.query(
      "select 1 from booking_order o join payment_attempt a on a.order_id=o.id where o.hold_id=$1 and a.state in ('pending','review','verified')",
      [holdId],
    );
    if (processing.rowCount) throw new ConflictException();
    const changed = await db.query(
      "update seat_hold set state='released',release_key=$2 where id=$1 and state='active'",
      [holdId, key],
    );
    if (!changed.rowCount) return;
    await db.query("update performance_seat set status='available',hold_id=null where hold_id=$1", [
      holdId,
    ]);
    await publishChange(db, h.performance_id);
  });
}
