import { Pool } from "pg";
export function required(name: string) {
  const value = process.env[name];
  if (!value) throw Error(`Missing ${name}`);
  return value;
}
export const pool = new Pool({
  connectionString: required("DATABASE_URL"),
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
});
export async function transaction<T>(work: (db: import("pg").PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
export { expireLocked, lockShow, publishChange, sweep } from "./availability";
export { merchant, reconcilePayments, settle } from "./settlement";
