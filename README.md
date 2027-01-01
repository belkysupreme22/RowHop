# RowHop

Responsive cinema and football booking for Addis Ababa. The sandbox includes interactive seat comparison, group voting, temporary holds, simulated payment, QR admission and cancellation review. This is a local sandbox. No real charges or valid admission passes are created.

[Architecture](docs/m0/01-architecture.md) · [Data model](docs/m0/02-data-model.md) · [Target API](docs/m0/openapi.yaml) · [M1 foundation](docs/M1.md) · [M2 cinema](docs/M2.md) · [M3 stadium](docs/M3.md) · [M4 groups](docs/M4.md) · [M5 payments](docs/M5.md) · [M6 admission](docs/M6.md) · [M7 release rehearsal](docs/M7.md) · [Social sign-in](docs/social.md)

**M7 status** · Both local booking journeys, contention tests, restore and rollback passed. Physical phones, observed usability sessions and external staging remain open. [Review the results and repeat the rehearsal](docs/M7.md).

## Start a sandbox

Use Node 24, pnpm 11.25.0, Docker and Docker Compose. Run these commands from the repository root. Generate the ignored local credentials once per database volume. Keep them private.

```sh
pnpm install --frozen-lockfile
node infra/setup.mjs
sh infra/build.sh
docker compose up -d --wait --wait-timeout 120
```

Open [RowHop](http://127.0.0.1:4810). Pick an event, change party size and seat preference, save the draft and sign in using organiser@example.com. For the cinema journey, choose Umbra, set three tickets, select a screening, preview F8, compare and continue. For football, choose Addis Derby, set three tickets and preview section 213. Pin a view, change tier and preview again to compare. Read the code in the [local inbox](http://127.0.0.1:4811). All sandbox email stays in Mailpit. Anyone with local inbox access can see the codes. Keep every service bound to loopback.

To try group booking, select at least two seats, open the preview and choose **Plan with friends**. Verify your email, assign friends to seats and copy the private link. Open it in separate browser profiles. Each guest needs their own invited address. Use fictional addresses in the local sandbox.

After holding seats, choose **Continue to checkout**. Try **Decline** first, then retry with **Approve**. For the recovery demo, select **Delay approval**, pay, reload and reopen the order from My tickets. [See the failure scenarios and reconciliation report](docs/M5.md).

For the original single guest test, open a separate browser profile. The seed invites sara@example.com. Run the following locally to copy the private link on macOS. The invitation lasts seven days after first seeding.

```sh
source infra/local.sh
printf '%s/join#%s' "$ORIGIN" "$INVITE_TOKEN" | pbcopy
```

Stop with `docker compose down`. Start again without regenerating credentials. On the original workstation, `/private/tmp/rh-compose` was used in place of `docker compose` because the CLI plugin was absent. That temporary executable may disappear after reboot.

## Verify

```sh
pnpm generate
git diff --exit-code packages/contracts
pnpm lint && pnpm typecheck && pnpm test
pnpm exec playwright-core install chromium
source infra/local.sh
node --import tsx tests/staging.ts
node --import tsx tests/cinema.ts
node --import tsx tests/cinema.ts --stadium
node --import tsx tests/groups.ts
node --import tsx tests/payments.ts
node --import tsx tests/staff.ts
node --import tsx tests/sign-in.ts
node --import tsx tests/admission.ts
node --import tsx tests/social.ts
pnpm e2e
node --import tsx tests/seat-flow.ts
node --import tsx tests/football.ts
node --import tsx tests/posters.ts
node --import tsx tests/group-flow.ts
node --import tsx tests/checkout-flow.ts
```

The integration suite requires the isolated sandbox. It uses a disposable operator, creates customer sessions and claims the seeded invitation. Never point it at a shared or live database. Set CHROME to an existing Chromium executable to skip browser installation.

## Repository map

| Path | Responsibility |
| --- | --- |
| apps/web | Farm.js React routes, customer screens and public event rendering |
| apps/api | NestJS HTTP boundary, Better Auth, claim transactions and SSE |
| apps/worker | Hold expiry, payment verification, refund reconciliation and heartbeat |
| packages/db | Postgres connections, Drizzle schema, migrations and fixtures |
| packages/domain | Framework-independent membership and stream rules |
| packages/contracts | Generated OpenAPI types and typed HTTP client |
| infra | Image builds, sandbox setup and Caddy routing |
| tests | Contract, domain, integration, accessibility and browser checks |

Create additional packages when their first implementation lands. Keep application secrets out of the web image and generated client. Commit the OpenAPI source and generated types together.
