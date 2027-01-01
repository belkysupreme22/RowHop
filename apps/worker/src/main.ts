import { setTimeout as sleep } from "node:timers/promises";
import { pool, reconcilePayments, sweep } from "@rowhop/db";

let running = true;
process.on("SIGTERM", () => {
  running = false;
});
while (running) {
  try {
    await sweep();
    await reconcilePayments();
    await pool.query(`insert into worker_heartbeat(name,seen_at) values('sandbox',now())
on conflict(name) do update set seen_at=now()`);
    await pool.query("delete from verification where \"expiresAt\" < now()-interval '1 day'");
  } catch {
    console.error("Worker database check failed");
  }
  await sleep(5000);
}
await pool.end();
