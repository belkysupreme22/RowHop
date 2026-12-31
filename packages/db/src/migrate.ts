import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pool } from "./index";

try {
  await migrate(drizzle(pool), { migrationsFolder: "packages/db/migrations" });
} finally {
  await pool.end();
}
