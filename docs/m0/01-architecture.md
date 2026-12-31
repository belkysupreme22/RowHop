# Architecture and scope

**M0 · Decision record 01 · Accepted framework**  
The first sellable unit is one reserved seat at one performance. The first working slice is a fictional cinema screening from discovery to a revocable ticket. Run the same contract against football before the public sandbox opens.

![System architecture](architecture.svg)

## Why Farm.js

Use Farming Labs Farm.js with React and strict TypeScript in `apps/web`. Baseline the tested 0.2.20 / 19.3.1 / Node 24 combination. Review current patches and lock compatible versions together in M1. Keep experimental compiler and RSC features off initially. Deploy the [Node target](https://farmjs.dev/docs/deployment) under Caddy.

The [RowHop experiment](../../../rowhop-benchmark/RowHop-benchmark.html) found 5,437 versus 1,275 dynamic homepages/s at 20 local clients, 96.5 versus 145.9 KiB transferred JavaScript, and 52 ms first paint for both. Next.js applied edits faster. Four rounds, fixed data and software WebGL give no basis for predicting purchases/s or phone FPS. The prototype used its original DOM handlers after hydration. M1 must prove native multi-page React navigation, error boundaries, private page isolation and rollback.

## Ownership and request boundaries

| Owner | Contract |
|---|---|
| Farm.js web | Server-render public discovery, event and venue pages. Hydrate the viewer on demand. Provide a navigable text seat list. Render private pages with user-scoped requests. No SQL or merchant secrets. |
| NestJS API | Own Better Auth, sessions, permissions, validation, REST, SSE, QR issuance and webhooks. One module owns each write. The checkout application service coordinates cross-module transactions. |
| PostgreSQL | Own seats, plans, quotes, payments, tickets, jobs, deduplication and audit. No availability truth in local storage, React Query or a process map. |
| Worker | Claim durable work in batches, retry with jitter and bounded attempts, quarantine exhausted jobs and alert operations. Reconcile uncertain payments, expire holds and deliver email. |
| CDN | Immutable, versioned public textures, 3D meshes, poster variants and fallback photos. No private responses or signed admission data. |

Caddy terminates TLS on one origin. Route `/api/auth/*` to Better Auth in the API, `/api/v1/*` to NestJS, all app pages to Farm. Disable proxy buffering on event streams. Keep POST handlers, group pages, staff views, ticket URLs and authenticated responses out of shared caches, indexing, prerendering, [Markdown mirrors](https://farmjs.dev/docs/markdown) and agent tools. Test alternate representations directly. Only explicitly public discovery pages may be cached. A cached price is indicative until quoted.

## Page contract

| Route | Required states |
|---|---|
| `/`, `/explore`, `/events/:id` | Browse anonymously. Empty listings, fallback image, saved events and next action. Prioritise a live hold, today's ticket, then a pending plan. |
| `/performances/:id/seats` | Party 1–6, recommendations, visible unit and group costs, zoom, linked comparison, stale availability, accessible list, no matching seats and alternatives. |
| `/join`, `/groups/:id` | Claim, invited, going, declined, replaced, seat changed, checkout in progress, expired, ticket ready and cancelled. |
| `/checkout/:id`, `/orders/:id` | Server deadline, amount and cancellation terms, pending verification, retry, paid, expired, refund pending and support case. |
| `/tickets`, `/tickets/:id` | Upcoming, private guest pass, redeemed, revoked, history. Recheck status on focus. |
| `/ops`, `/gate` | Separate permissions, event scope, duplicate scan, offline refusal, refund queue and audited seat blocks. |

## Runtime decisions

- Use REST for commands and SSE for notifications. Use schema-generated clients. Keep Three.js behind a renderer interface that accepts a seat and layout revision. Both views use the same match or film clock.
- Browser drafts contain event IDs and preferences only. Restore them after sign-in and recheck availability. Never store gateway results as authority. A failed renderer cannot prevent checkout.
- Monorepo boundaries follow the [development plan](../../../booking-design/RowHop-development-plan.md). Use pnpm, Docker Compose, managed PostgreSQL, one web image, API image and worker image. Sandbox, staging and live secrets and data stay isolated.
- Proposed recovery targets are RPO 15 minutes and RTO 60 minutes. After a restore freeze sales and scanning until provider and gate records reconcile. Rehearse restore and backward-compatible rollback on staging. An unverified recovery plan blocks the live pilot.

