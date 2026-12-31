# Customer social sign-in

Email OTP remains available. Google and Apple are independent options. The API lists enabled names at GET /api/auth/providers. It rejects partial configuration at startup. Credentials stay with the API. No social provider grants an operator session.

## Google

Register a web OAuth client following [Better Auth's Google guide](https://www.better-auth.com/docs/authentication/google). For the local sandbox the origin is `http://127.0.0.1:4810` and the exact callback is `http://127.0.0.1:4810/api/auth/callback/google`. Register the deployed HTTPS callback separately.

Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the ignored .env or inject them through the deployment secret manager. Use a dedicated test project.

## Apple

Use a verified HTTPS domain and [Apple Services ID configuration](https://www.better-auth.com/docs/authentication/apple). Register `https://YOUR-DOMAIN/api/auth/callback/apple` and set ORIGIN to the same HTTPS origin with no trailing slash. Supply APPLE_CLIENT_ID and APPLE_CLIENT_SECRET. The secret is the signed client-secret JWT. Keep the Apple private signing key outside RowHop and rotate the JWT before expiry. Local HTTP cannot complete Apple authorization. Use an isolated HTTPS test environment with a private mailbox and database.

## Verify

Recreate the API after configuration with `docker compose up -d --no-deps --force-recreate api`. Open /login and verify that only the configured providers appear. Confirm sign-in, cancellation, return to the original draft, second login with the same email, wrong-invite denial and logout separately for each provider.

Better Auth handles OAuth state, token verification and sessions. Linking requires a matching verified email on both accounts. Apple Hide My Email can give a different address. In that case use the code sent to the invited address. Never merge by display name. Invitations stay out of OAuth URLs. The initiating tab retains the token across provider navigation for up to ten minutes, checks the deadline on return and removes the stored copy when read. The API still verifies ownership on every claim.

The automated test uses fixture credentials and intercepts outbound browser navigation. It verifies real Better Auth authorization URL generation, callback destinations, state presence, cancellation and email fallback. Provider consent, token exchange, account linking and real-world redirects still require registered clients.
