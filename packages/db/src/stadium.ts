import type { PoolClient } from "pg";
import { stadiumLayout, stadiumSeats } from "../../domain/src/stadium";

export async function publishDerby(db: PoolClient) {
  await db.query(
    `insert into cinema_layout values ($1,'10000000-0000-4000-8000-000000000041',1,'/stadium/layout-v1.json') on conflict do nothing`,
    [stadiumLayout],
  );
  // Keep a single open fixture. Repeat deployments never replace held or sold seats.
  const { rows } = await db.query(
    `select id from performance where layout_id=$1 and sales_close>now() limit 1`,
    [stadiumLayout],
  );
  if (rows.length) return;
  const fixture = await db.query(
    `insert into performance(event_id,layout_id,starts_at,sales_close)
select '10000000-0000-4000-8000-000000000002',$1,kickoff,kickoff-interval '5 minutes'
from (select ((now() at time zone 'Africa/Addis_Ababa')::date+7+time '17:00') at time zone 'Africa/Addis_Ababa' kickoff) schedule
on conflict do nothing returning id`,
    [stadiumLayout],
  );
  if (!fixture.rowCount) return;
  const seats = stadiumSeats();
  if (seats.length !== 29280) throw Error("Unexpected Addis Arena capacity");
  await db.query(
    `insert into performance_seat(performance_id,id,section_id,label,price,status)
select $1,id,section,label,price,status from jsonb_to_recordset($2::jsonb)
as seats(id uuid,section uuid,label text,price int,status text)`,
    [fixture.rows[0].id, JSON.stringify(seats)],
  );
}
