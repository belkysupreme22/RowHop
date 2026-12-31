# Contract rules and worked booking

[OpenAPI 3.0.3](openapi.yaml) covers 45 application operations and 29 schemas. [Operation index](operations.md) lists the human-readable surface. [Example messages](examples.json) include expected rejection cases. These are design contracts. There is no running production API.

## Request rules

- Base path `/api/v1`. Better Auth owns `/api/auth/*` separately. Generate the adapter types from the pinned library in M1. Validate cookie naming and staff authentication strength in staging.
- Authorise every resource ID. For a valid session lacking access return 403 or conceal existence with 404. Return 401 for no session, 410 for an expired authorised resource, 422 for business rules and 429 with Retry-After for throttling.
- Require an Idempotency-Key UUID for each authenticated command. Scope by actor, operation and resource. Same input replays the stored outcome, including after timeout. Different input with the same key returns 409 KEY_REUSED. Keep a stable receipt and avoid persisting raw credential responses.
- Member changes, votes, link issue and cancellation require If-Match with the quoted plan version. A stale request returns 412 PLAN_CHANGED. Refresh and let the user decide. Never blindly retry a stale edit.
- Availability conflicts return 409 SEAT_CONFLICT plus IDs and refresh path. Other conflicts include PRICE_CHANGED, VOTES_UNRESOLVED, PAYMENT_PENDING and ALREADY_REDEEMED. Scans with a valid request use 200 with a decision. Duplicate scan decisions are not server errors.
- Public inventory returns all cinema seats. Stadium overview returns section counts and an empty seat array until a section is requested. The static manifest maps IDs to camera data. Never reveal a held seat's customer or deadline publicly.
- A plan quote requires both plan ID and version, exact active seat membership and no unresolved votes. Unnamed extras are owned by the organiser. All change payloads reject irrelevant fields at domain validation.

## One example from end to end

| Step | Result |
|---|---|
| Read Umbra | F6, F7 and F8 are available at 35000 minor units each. The three-seat proposal totals ETB 1,050. |
| Create and claim | Organiser claims F6. Sara and Dani follow one link, verify separate emails and receive distinct member IDs for F7 and F8. |
| Resolve replies | Sara declines. Dani accepts. Checkout is blocked until the organiser resolves F7. Releasing it preserves Dani at F8. The two seats are no longer contiguous. Surface this explicitly. |
| Quote and hold | Quote F6 and F8, 70000 minor units, zero demo fee. Confirm the gap. Hold both or neither. If a rival buys F8, return 409 and require an alternate selection. |
| Pay | Accept terms, create order, start hosted attempt, redirect, verify, then deliver the two tickets. Return and webhook can arrive in either order. |
| Admit | Dani's guest wallet identifies F8. The first valid gate request admits once. A second independent scan returns duplicate. |

## Event protocol

The snapshot and subscription use the same scope. Use `after` on first connect. Last-Event-ID wins on reconnect. The numeric ID equals the committed revision. Include the decimal ID and event name in the SSE envelope. Use the Delta JSON shape in data. A reset means discard local changes and request a new snapshot. Section streams can advance the cursor with an empty changes array to preserve sequence continuity.

For gaps, stale quotes and late payments, keep the last confirmed state visible until the API returns a new one. Never issue optimistic tickets or announce seat ownership before a committed hold. Use separate credential fetches with private no-store responses, not query-string bearer tokens.

## Provider boundary

The incoming Chapa JSON is intentionally extensible. Require the payload-bound `x-chapa-signature` under the proposed merchant contract and verify it before accepting delivery. Validate actual provider fixtures and selected version before rollout. If merchant callbacks cannot satisfy this, pause activation and review the integration. Store only approved evidence fields. [Provider webhook documentation](https://developer.chapa.co/integrations/webhooks)

## Explicit omissions

An integration with a third-party ticketing system, multi-merchant settlement, external ticket transfers, offline gate reconciliation and split payments require separate decisions. In-app ticket viewing by the verified beneficiary and organiser is supported. An exported copy of a QR cannot act as proof of current validity.
