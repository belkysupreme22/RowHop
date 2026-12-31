import type { PoolClient } from "pg";
export async function publishCinema(db: PoolClient) {
  await db.query(
    `insert into cinema_layout values ('10000000-0000-4000-8000-000000000030','10000000-0000-4000-8000-000000000031',1,'/cinema/layout-v1.json') on conflict do nothing`,
  );
  await db.query(`insert into performance(event_id,layout_id,starts_at,sales_close)
select '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000030',start_time,start_time-interval '5 minutes'
from (select ((now() at time zone 'Africa/Addis_Ababa')::date+d+t) at time zone 'Africa/Addis_Ababa' start_time
from generate_series(0,7) d cross join unnest(array[time '15:30',time '18:30',time '21:00']) t) sessions
on conflict do nothing`);
  await db.query(`insert into performance_seat(performance_id,id,label,price,status)
select p.id,('20000000-0000-4000-8000-'||lpad((n+1)::text,12,'0'))::uuid,chr(65+n/16)||(1+n%16),35000,
case when n in (0,15,144,159) then 'blocked' when (n*13+extract(hour from p.starts_at)::integer)%11 in (0,1) and n not between 85 and 89 then 'sold' else 'available' end
from performance p cross join generate_series(0,159) n where p.layout_id='10000000-0000-4000-8000-000000000030' and p.sales_close>now() on conflict do nothing`);
}
