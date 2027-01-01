import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generate } from "otplib";
import { provision } from "../apps/api/src/venue/provision";
import { pool, transaction } from "../packages/db/src";

const file = ".env.venue-demo";
try {
  if (process.argv.includes("--code")) {
    const { secret } = JSON.parse(readFileSync(file, "utf8"));
    console.log(await generate({ secret }));
  } else {
    if (
      process.env.ROWHOP_ENV !== "sandbox" ||
      new URL(process.env.DATABASE_URL ?? "").hostname !== "127.0.0.1"
    )
      throw Error("Local sandbox only");
    const account = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : await provision();
    if (!existsSync(file))
      writeFileSync(file, JSON.stringify(account, null, 2), { flag: "wx", mode: 0o600 });
    await transaction(async (db) => {
      await db.query(
        "insert into operator_grant(user_id,venue_id) select distinct $1,venue from cinema_layout on conflict do nothing",
        [account.id],
      );
      await db.query(
        "insert into gate_grant(user_id,performance_id,gate) select $1,id,'North' from performance where starts_at>now()-interval '3 hours' on conflict do nothing",
        [account.id],
      );
    });
    console.log(
      "Local staff details saved in .env.venue-demo. Use --code for the current sandbox authenticator code.",
    );
  }
} finally {
  await pool.end();
}
