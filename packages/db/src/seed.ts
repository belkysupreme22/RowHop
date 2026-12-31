import { createHash } from "node:crypto";
import { publishCinema } from "./cinema";
import { pool, required, transaction } from "./index";
import { publishDerby } from "./stadium";

if (required("ROWHOP_ENV") !== "sandbox") throw Error("Sandbox only");
const digest = createHash("sha256").update(required("INVITE_TOKEN")).digest("hex");
try {
  await transaction(async (db) => {
    await db.query(`insert into event values
('10000000-0000-4000-8000-000000000001','Umbra','cinema','A lost pilot follows a signal across a frozen valley. Above her, the eclipse begins.','/posters-v1.png'),
('10000000-0000-4000-8000-000000000002','Addis Derby','football','Two city rivals meet under the lights at Addis Arena.','/posters-v1.png')
on conflict do nothing`);
    await publishCinema(db);
    await publishDerby(db);
    await db.query(
      `insert into plan (id,event_id,token_digest,expires_at) values
('10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000001',$1,now()+interval '7 days') on conflict(id) do nothing`,
      [digest],
    );
    await db.query(`insert into participant(id,plan_id,email) values
('10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000011','sara@example.com') on conflict do nothing`);
    await db.query(`insert into outbox_event(topic,resource_id,revision,payload)
select 'inventory','10000000-0000-4000-8000-000000000021',n,'{"kind":"reset"}'::jsonb from generate_series(1,2) n on conflict do nothing`);
  });
} finally {
  await pool.end();
}
