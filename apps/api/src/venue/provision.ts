import { randomUUID } from "node:crypto";
import { pool, required } from "@rowhop/db";
import { generate } from "otplib";
import { origin, staffIdentity } from "../auth";

// Local MFA enrollment is deliberately outside the HTTP router.
export async function provision() {
  if (
    required("ROWHOP_ENV") !== "sandbox" ||
    new URL(origin).hostname !== "127.0.0.1" ||
    new URL(required("DATABASE_URL")).hostname !== "127.0.0.1"
  )
    throw Error("Local sandbox only");
  const admin = staffIdentity(true);
  const email = `ops-${randomUUID()}@example.com`,
    password = randomUUID();
  const signup = await admin.api.signUpEmail({
    body: { email, password, name: "Local operator" },
    headers: { origin },
    asResponse: true,
  });
  if (!signup.ok) throw Error("Unable to provision local staff");
  const { user } = await signup.json();
  const cookie = signup.headers
    .getSetCookie()
    .map((s) => s.split(";")[0])
    .join("; ");
  const headers = { origin, cookie };
  const enrollment = await admin.api.enableTwoFactor({ body: { password }, headers });
  if (enrollment.method !== "totp") throw Error("Expected authenticator enrollment");
  const secret = new URL(enrollment.totpURI).searchParams.get("secret");
  if (!secret) throw Error("Missing enrollment");
  await admin.api.verifyTOTP({ body: { code: await generate({ secret }) }, headers });
  await pool.query('delete from "staffSession" where "userId"=$1', [user.id]);
  return { id: String(user.id), email, password, secret };
}
