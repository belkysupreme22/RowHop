import type { PoolClient } from "pg";
import { pool, transaction } from "./index";

// All writers take the screening lock before mutating seats or advancing its cursor.
export async function lockShow(db: PoolClient, id: string) {
  return (await db.query("select * from performance where id=$1 for update", [id])).rows[0];
}
export async function publishChange(db: PoolClient, id: string) {
  await db.query(
    `with advanced as (update performance set revision=revision+1 where id=$1 returning revision)
insert into outbox_event(topic,resource_id,revision,payload)
select 'inventory',$1,revision,'{"kind":"reset"}'::jsonb from advanced`,
    [id],
  );
}
export async function expireLocked(db: PoolClient, id: string) {
  const expired = await db.query(
    `with due as (update seat_hold set state='expired' where performance_id=$1 and state='active'
and expires_at<=clock_timestamp() returning id)
update performance_seat set status='available',hold_id=null where performance_id=$1 and hold_id in (select id from due)`,
    [id],
  );
  if (expired.rowCount) await publishChange(db, id);
}
export async function sweep() {
  const { rows } = await pool.query(
    "select distinct performance_id from seat_hold where state='active' and expires_at<=now() limit 50",
  );
  for (const row of rows)
    await transaction(async (db) => {
      await lockShow(db, row.performance_id);
      await expireLocked(db, row.performance_id);
    });
}
