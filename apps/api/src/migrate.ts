import { pool } from "@rowhop/db";
import { getMigrations } from "better-auth/db/migration";
import { customers, staff } from "./auth";

try {
  for (const identity of [customers, staff]) {
    const { runMigrations } = await getMigrations(identity.options);
    await runMigrations();
  }
} finally {
  await pool.end();
}
