import { pool, required } from "@rowhop/db";
import { betterAuth } from "better-auth";
import { emailOTP, twoFactor } from "better-auth/plugins";

import { socialProviders } from "./providers";
export const origin = required("ORIGIN");
export const providers = socialProviders(origin, process.env);
const common = {
  database: pool,
  baseURL: origin,
  rateLimit: { enabled: true, storage: "database" as const },
  trustedOrigins: [origin],
};
export const customers = betterAuth({
  ...common,
  secret: required("AUTH_SECRET"),
  socialProviders: providers,
  trustedOrigins: providers.apple ? [origin, "https://appleid.apple.com"] : [origin],
  account: {
    encryptOAuthTokens: true,
    accountLinking: { enabled: true, requireLocalEmailVerified: true, allowDifferentEmails: false },
  },
  onAPIError: { errorURL: `${origin}/login?failed=1` },
  plugins: [
    emailOTP({
      // Local browsers, tests and invited guests share a single loopback bucket.
      rateLimit:
        process.env.ROWHOP_ENV === "sandbox" && origin === "http://127.0.0.1:4810"
          ? { window: 60, max: 15 }
          : undefined,
      expiresIn: 300,
      allowedAttempts: 4,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp }) {
        if (required("ROWHOP_ENV") !== "sandbox") throw Error("Configure live delivery first");
        const result = await fetch(`${required("MAIL_URL")}/api/v1/send`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            From: { Email: "tickets@rowhop.example" },
            To: [{ Email: email }],
            Subject: "Sign in to RowHop",
            Text: `Your RowHop code is ${otp}. It expires in five minutes.`,
          }),
          signal: AbortSignal.timeout(4000),
        });
        if (!result.ok) throw Error("Mailbox unavailable");
      },
    }),
  ],
});
export function staffIdentity(provisioning = false) {
  return betterAuth({
    ...common,
    secret: required("STAFF_SECRET"),
    basePath: "/api/staff-auth",
    advanced: { cookiePrefix: "rowhop-staff" },
    user: { modelName: "staffUser" },
    account: { modelName: "staffAccount" },
    verification: { modelName: "staffVerification" },
    session: { modelName: "staffSession", expiresIn: 3600 },
    emailAndPassword: { enabled: true, disableSignUp: !provisioning },
    plugins: [twoFactor({ issuer: "RowHop Operations" })],
  });
}
export const staff = staffIdentity();
