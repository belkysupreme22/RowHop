# Booking, identity and failure handling

**M0 · Decision record 03 · Guest claims**  
The organiser shares one plan URL. The link identifies the plan. A verified invited email identifies the person. No guest password or manual reply code. This changes the prototype's name picker and needs observed testing before rollout.

## Permission matrix

| Identity | Allowed | Denied |
|---|---|---|
| Visitor | Public listings, inventory snapshot, 3D, recommendations, limited invitation preview | Guest roster, holds, checkout and ticket credentials |
| Verified organiser | Own plans, replacements, quotes, payment, order recovery and cancellation request | Redeeming tickets or accessing unrelated orders |
| Claimed guest | Own vote, own seat view, consenting roster names and status, own issued ticket | Other passes, payment details, seat reassignment or cancellation |
| Venue operator | Assigned venue import, publish, price and block seats, pause sales, review exceptions | Other venues, gate admission without scanner role, refunds without refund grant |
| Refund approver | Approve or deny scoped requests under saved terms with audit reason | Arbitrary provider transactions |
| Gate staff | Online validation for explicitly assigned performance | Financial records, remote venues and unrelated performances |

Keep Better Auth in NestJS. Customer email OTP and staff credential plus TOTP are separate policies. Never infer staff assurance from a passwordless session. Use secure HTTP-only cookies, CSRF and origin checks on browser writes, generic OTP responses, limited retries and session revocation. Rate-limit by account and source. Restrict service credentials to required jobs. [Better Auth OTP](https://better-auth.com/docs/plugins/email-otp) · [Staff MFA considerations](https://better-auth.com/docs/plugins/2fa)

Use a high-entropy revocable token in a URL fragment. Remove it from browser history after exchange. Preview returns event, venue, time and expiry only. Claim by verified email and atomically bind the membership once. An expired proposal cannot admit new claims. Already claimed members recover paid tickets through their account. Reissuing the shared URL invalidates the previous token. Send replacement links privately. Log only opaque references.

## Group and seat decisions

- A plan starts at version 1. The organiser is going. Other people start waiting. A vote does not reserve a seat. Plans expire at the earlier of 24 h and sales close.
- Release removes only that membership and assignment. Replace revokes the former claim and assigns a fresh member ID. Keep-extra transfers the seat to the organiser. Never compact the roster to map names onto seats.
- Reconfirm only a changed seat, cost or performance. Before quoting, block unresolved members. Freeze a versioned plan once held. Unlock on release or expiry if sales remain open.
- A solo purchase skips planning. The organiser may also purchase unnamed extra seats. One organiser, one currency, one merchant and up to six seats per order.

![Order and admission states](lifecycle.svg)

## Transaction protocol

1. Quote the current lines and fee for 60 seconds or until sales close. A quote is a price snapshot, not a reservation. Revalidate the plan version, access rights, prices, terms and every seat at hold time.
2. Deduplicate the command within its actor scope. Lock plan if present, then affected inventory rows ordered by performance and seat, then holds, orders, attempts and tickets in stable ID order. A worker must follow the same order. No provider call inside a transaction.
3. For reclaiming an expired block, discover all affected hold lines first. Lock the sorted union and recheck owners. Retry on changed membership of that set. Read database wall time after acquiring locks. Release only seats still owned by the expired hold.
4. If any seat conflicts, roll back the entire request and return 409. Include affected IDs and a new availability link. Never silently split a group. Otherwise commit the hold, all lines, deadline and stream event together. Use the earlier of five minutes and sales close.
5. Create an order from the valid hold. Start one payment attempt with a unique transaction reference. If initiation times out, expose pending verification. Reconcile the original reference before permitting another charge.
6. On verified success lock the same resources and recheck owner and deadline. While active, convert every held seat to sold, apply the payment, issue one ticket per seat and enqueue notifications atomically. A retried notification cannot create another ticket.

## Payment, cancellation and admission

| Trigger | Decision |
|---|---|
| Browser returns from checkout | Read order status. Show pending verification until the API confirms. Never trust redirect parameters. |
| Webhook received | Validate provider authentication against the received body, durably deduplicate, acknowledge, then verify via provider API. Match merchant context, transaction reference, final status, currency and amount. |
| Decline or unknown outcome | Retry a definite decline within the same deadline using a new attempt. Block retry on uncertain status. Reconcile pending attempts with backoff and alert on ageing cases. |
| Paid after expiry or twice | Record the successful attempt. Do not grant another seat. Open refund review, notify the organiser and track resolution independently. |
| Cancellation requested | Verify saved terms and no prior admission. Suspend passes during review. On denial restore valid passes. On approval revoke, release eligible seats and submit a uniquely referenced refund. A refund failure remains an open case. |
| Gate request | Authenticate staff and validate performance, gate, time and ticket. Atomically change valid to redeemed once. A repeated request ID returns the original result. A fresh scan of that code is rejected. No offline admission. |

**Chapa decision** — Hosted ETB checkout. Never accept a card number, PIN or wallet OTP in RowHop. Confirm enabled methods, settlement, refund eligibility, provider test vectors and retry behaviour with the actual merchant before live use. [Checkout](https://developer.chapa.co/integrations/accept-payments) · [Verification](https://developer.chapa.co/integrations/verify-payments) · [Webhooks](https://developer.chapa.co/integrations/webhooks) · [Refunds](https://developer.chapa.co/refund)

## Live updates and recovery

Return a snapshot with its revision in one consistent read. Subscribe with that cursor. An inventory event contains changed IDs and states or an invalidation. A plan or order event contains only its revision and reason. Fetch the authorised projection after notification. A public stream never carries identity, hold IDs, codes or roster details.

Allocate consecutive revisions per aggregate by updating its stream head in the write transaction. Persist the event in the outbox. Deliver at least once. LISTEN/NOTIFY is a wake-up hint. Re-read committed events after connecting, on reconnect and on periodic wake-up. Authorise at subscription and again before emitting private data. Disconnect on revoked claims. Coalesce changes for hot sections and measure stream-head contention before launch.

Send a heartbeat every 15 seconds. Keep 24 hours of replay initially. Reconnect with Last-Event-ID, ignoring previously applied revisions. An expired cursor or gap triggers reset and a fresh snapshot. Poll every 10 seconds with jitter on stream failure. Display a stale banner after 30 seconds without a heartbeat or successful read. Disable purchase while offline and always recheck server state on reconnect.
