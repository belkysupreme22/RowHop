import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { generate } from "otplib";
import { request } from "playwright-core";
import { origin, staffIdentity } from "../apps/api/src/auth";
import { pool } from "../packages/db/src";

assert.equal(process.env.ROWHOP_ENV, "sandbox");
const admin = staffIdentity(true);
const email = `ops-${randomUUID()}@example.com`;
const password = randomUUID();
const venue = randomUUID();
const headers = { origin };
const context = await request.newContext({ baseURL: origin, extraHTTPHeaders: headers });
const access = () => context.get(`/api/v1/ops/venues/${venue}/access`);
try {
  const signup = await admin.api.signUpEmail({
    body: { email, password, name: "Operator" },
    headers,
    asResponse: true,
  });
  assert.equal(signup.status, 200);
  const { user } = await signup.json();
  const cookie = signup.headers
    .getSetCookie()
    .map((v) => v.split(";")[0])
    .join("; ");
  const enrollment = await admin.api.enableTwoFactor({
    body: { password },
    headers: { cookie, origin },
  });
  assert.equal(enrollment.method, "totp");
  const secret = new URL(enrollment.totpURI).searchParams.get("secret");
  assert.ok(secret);
  await admin.api.verifyTOTP({
    body: { code: await generate({ secret }) },
    headers: { origin, cookie },
  });
  await pool.query('delete from "staffSession" where "userId"=$1', [user.id]);
  await pool.query("insert into operator_grant values ($1,$2)", [user.id, venue]);
  const first = await context.post("/api/staff-auth/sign-in/email", { data: { email, password } });
  assert.equal(first.status(), 200);
  assert.equal((await first.json()).twoFactorRedirect, true);
  assert.equal((await access()).status(), 403);
  const verify = await context.post("/api/staff-auth/two-factor/verify-totp", {
    data: { code: await generate({ secret }) },
  });
  assert.equal(verify.status(), 200);
  assert.equal((await access()).status(), 200);
  assert.equal((await context.get(`/api/v1/ops/venues/${randomUUID()}/access`)).status(), 403);
  await pool.query("delete from operator_grant where user_id=$1", [user.id]);
  assert.equal((await access()).status(), 403);
  console.log("Staff MFA, venue isolation and grant revocation passed");
} finally {
  await context.dispose();
  await pool.query(
    'delete from operator_grant where user_id in (select id from "staffUser" where email=$1)',
    [email],
  );
  await pool.query('delete from "staffUser" where email=$1', [email]);
  await pool.end();
}
