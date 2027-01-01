import { createHash, createHmac, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import type { Model } from "@rowhop/contracts";
import { pool, required, transaction } from "@rowhop/db";
import { uuid } from "@rowhop/domain";

type DB = Parameters<Parameters<typeof transaction>[0]>[0];
type Actor = { id: string; email: string };
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const linkToken = (nonce: string) =>
  createHmac("sha256", required("AUTH_SECRET")).update(`group:${nonce}`).digest("base64url");
export function valid(id: string) {
  if (typeof id !== "string" || !uuid.test(id)) throw new BadRequestException();
  return id.toLowerCase();
}
export async function readPlan(
  actor: string,
  id: string,
  db: Pick<DB, "query"> = pool,
): Promise<Model["Plan"]> {
  const p = (
    await db.query(
      `select p.id,p.version,p.version revision,p.performance_id "performanceId",p.expires_at "expiresAt",e.title "eventTitle",s.starts_at "startsAt",
 case when e.kind='football' then 'Addis Arena' else 'Screen One' end "venueName",me.id "viewerId",
 case when me.role='organiser' then h.id end "holdId",
 case when exists(select 1 from seat_hold paid join quote pq on pq.id=paid.quote_id where pq.plan_id=p.id and paid.state='consumed') then 'paid' when p.cancelled_at is not null then 'cancelled' when h.id is not null then 'held' when p.expires_at<=now() then 'expired' else 'planning' end state,
 (select json_agg(json_build_object('id',m.id,'displayName',case when me.role='organiser' or me.id=m.id then m.display_name else case when m.role='organiser' then 'Organiser' else 'Guest' end end,
 'role',m.role,'vote',m.vote,'claim',case when m.user_id is null and m.role='friend' then 'pending' else 'claimed' end,
 'label',i.label,'priceMinor',m.price,'seatId',m.seat_id,'available',i.status='available' and i.price=m.price) order by i.id)
 from participant m join performance_seat i on i.performance_id=p.performance_id and i.id=m.seat_id where m.plan_id=p.id and m.revoked_at is null) members
 from plan p join event e on e.id=p.event_id join performance s on s.id=p.performance_id
 join participant me on me.plan_id=p.id and me.user_id=$2 and me.revoked_at is null
 left join lateral (select a.id from seat_hold a join quote q on q.id=a.quote_id where q.plan_id=p.id and a.state='active' and a.expires_at>now() limit 1) h on true
 where p.id=$1`,
      [valid(id), actor],
    )
  ).rows[0];
  if (!p) throw new NotFoundException();
  if (!p.holdId) delete p.holdId;
  return p;
}
export function owner(p: Model["Plan"]) {
  if (!p.members.some((m) => m.id === p.viewerId && m.role === "organiser"))
    throw new ForbiddenException();
}
export async function lockPlan(db: DB, actor: string, id: string, version: number) {
  await db.query("select id from plan where id=$1 for update", [valid(id)]);
  const p = await readPlan(actor, id, db);
  if (p.state === "expired" || p.state === "cancelled") throw new GoneException();
  if (p.version !== version) throw new PreconditionFailedException();
  if (p.state !== "planning") throw new ConflictException();
  return p;
}
export async function checkGroup(
  db: DB,
  actor: string,
  id: string,
  version: number,
  show: string,
  seats: string[],
) {
  const p = await lockPlan(db, actor, id, version);
  owner(p);
  if (
    p.performanceId !== show ||
    p.members
      .map((m) => m.seatId)
      .sort()
      .join() !== seats.join() ||
    p.members.some((m) => m.vote !== "going" || !m.available)
  )
    throw new ConflictException();
  return p;
}
async function seat(db: DB, show: string, id: string) {
  const result = await db.query(
    "select price from performance_seat where performance_id=$1 and id=$2 and status='available'",
    [show, valid(id)],
  );
  if (!result.rowCount) throw new ConflictException();
  return result.rows[0].price;
}
function invite(name: string, email: string) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 60 ||
    typeof email !== "string" ||
    email.length > 254 ||
    !/^\S+@[^@\s]+\.[^@\s]+$/.test(email.trim())
  )
    throw new BadRequestException();
  return { name: name.trim(), email: email.trim().toLowerCase() };
}
async function add(
  db: DB,
  id: string,
  show: string,
  seatId: string,
  name: string,
  email: string,
  role: string,
  user?: string,
) {
  const price = await seat(db, show, seatId);
  await db
    .query(
      `insert into participant(id,plan_id,seat_id,display_name,email,role,user_id,price,vote)
 values(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,case when $5='friend' then 'waiting' else 'going' end)
 on conflict do nothing`,
      [id, seatId, name, email, role, user, price],
    )
    .then((r) => {
      if (!r.rowCount) throw new ConflictException();
    });
}
export async function create(db: DB, actor: Actor, body: Model["CreatePlan"]) {
  const show = valid(body?.performanceId),
    friends = body.friends;
  if (!Array.isArray(friends) || !friends.length || friends.length > 5)
    throw new BadRequestException();
  const id = randomUUID(),
    nonce = randomUUID();
  const r = await db.query(
    `insert into plan(id,performance_id,event_id,link_nonce,token_digest,expires_at)
 select $1,id,event_id,$3,$4,least(sales_close,now()+interval '24 hours') from performance where id=$2 and status='open' and sales_close>now()`,
    [id, show, nonce, digest(linkToken(nonce))],
  );
  if (!r.rowCount) throw new GoneException();
  await add(
    db,
    id,
    show,
    body.organiserSeatId,
    "Organiser",
    actor.email.toLowerCase(),
    "organiser",
    actor.id,
  );
  for (const f of friends) {
    const { name, email } = invite(f?.displayName, f?.email);
    await add(db, id, show, f.seatId, name, email, "friend");
  }
  return id;
}
export async function edit(db: DB, p: Model["Plan"], memberId: string, body: Model["Change"]) {
  owner(p);
  const m = p.members.find((m) => m.id === valid(memberId));
  if (!m || !["replace", "keep_extra", "release", "reassign"].includes(body?.action))
    throw new BadRequestException();
  if (body.action === "reassign") {
    const next = valid(body.seatId ?? "");
    if (p.members.some((other) => other.id !== m.id && other.seatId === next))
      throw new ConflictException();
    const price = await seat(db, p.performanceId, next);
    await db.query(
      "update participant set seat_id=$2,price=$3,vote=case when role='friend' and (seat_id<>$2 or price<>$3) then 'waiting' else vote end where id=$1",
      [m.id, next, price],
    );
    return;
  }
  if (m.role === "organiser") throw new ForbiddenException();
  await db.query(
    "update participant set revoked_at=now(),user_id=null,email=id::text where id=$1",
    [m.id],
  );
  if (body.action === "replace") {
    const f = invite(body.replacementName ?? "", body.replacementEmail ?? "");
    await add(db, p.id, p.performanceId, m.seatId, f.name, f.email, "friend");
  } else if (body.action === "keep_extra")
    await add(db, p.id, p.performanceId, m.seatId, "Extra seat", randomUUID(), "extra");
}
export function mutate(
  actor: Actor,
  key: string,
  request: unknown,
  run: (db: DB) => Promise<string>,
) {
  const fingerprint = digest(JSON.stringify(request));
  return transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [actor.id + valid(key)]);
    const prior = (
      await db.query("select * from group_command where actor=$1 and key=$2", [actor.id, key])
    ).rows[0];
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw new ConflictException("KEY_REUSED");
      return readPlan(actor.id, prior.plan_id, db);
    }
    const id = await run(db);
    await db.query("insert into group_command(actor,key,fingerprint,plan_id) values($1,$2,$3,$4)", [
      actor.id,
      key,
      fingerprint,
      id,
    ]);
    return readPlan(actor.id, id, db);
  });
}
