# PostgreSQL logical model

**M0 · Decision record 02 · Inventory authority**  
The sandbox assumes exclusive allocation. A real venue must guarantee exclusivity or supply an atomic upstream reservation contract. A periodically imported availability CSV cannot arbitrate two sales channels.

![Core entity relationships](inventory.svg)

## Dictionary

Each row has an immutable UUID `id` unless a composite key is named. Include `created_at` and `updated_at` instants, explicit foreign keys and restrictive deletion for financial or attendance history. Better Auth owns its own user, session, account and verification schema. Reference its opaque user IDs without assuming a UUID type. Times are UTC instants. Display Africa/Addis_Ababa. Money is integer ETB minor units, nonnegative and within safe integer range. A price of ETB 350 is stored as 35000.

| Entity | Required attributes and constraints |
|---|---|
| user_profile | Auth user PK, display_name, locale. Email ownership comes from the verified identity. |
| role_grant | user, role, venue, optional performance, granted_by, revoked_at. A scanner requires a performance. Unique active grant per scope. |
| venue | operator, name, timezone, address, status. One merchant assignment per performance. |
| layout | venue, revision, asset_manifest, units, approval_state, approved_by, surveyed_at. Unique venue + revision. Immutable on publication. |
| section | layout, code, name, tier. Unique layout + code. |
| seat | layout, section, external_key, row_code, number, aisle_segment, ordinal, pose, accessibility, companion_key, obstruction. Unique layout + external_key and section + row + number. Composite FK verifies section and layout. |
| event | kind, title, artwork_key, description, runtime, language. Film or fixture. |
| performance | event, venue, layout, merchant_ref, starts_at, sales_open, sales_close, status, pricing_revision, terms_revision. Enforce venue/layout compatibility and open < close ≤ start. |
| performance_seat | PK performance + seat, layout, amount_minor, status, hold_id?, deadline?, sold_item_id?, block_reason?. Match both parents through composite layout keys. One row per allocated seat. |
| saved_event | PK user + event. Private to user. |
| plan | performance, organiser, version, state, expires_at, link_digest, link_revoked_at. Unique active link digest. |
| participant | plan, stable member ID, role, name, invited_email_encrypted, email_lookup, claimed_user?, vote, claim_state. One organiser, one active verified member per user and plan. Unique email lookup per active invitation. |
| assignment | plan, participant, performance, seat, assigned_at, released_at?. Unique active participant and unique active plan + seat. Composite FKs bind member and performance to the plan. Proposals may overlap across plans. |
| quote | actor, performance, plan?, plan_version?, amount_minor, fee_minor, currency, terms_revision, pricing_revision, expires_at. Immutable. |
| quote_line | PK quote + seat, participant?, amount_minor. A line must reference the same performance. Freeze unassigned extras to the organiser. |
| hold | actor, quote unique, performance, expires_at, state. Hold items are the quote lines. Retain them after release. |
| booking_order | organiser, hold unique, performance, merchant_ref, state, total_minor, currency, accepted_terms_revision, confirmed_at?. One order per hold. |
| order_item | order, performance, seat, participant?, beneficiary_user, amount_minor, label_snapshot, status. Unique order + seat. Unique performance + seat for sold items only. |

![Payments and admission](payments.svg)

| Entity | Required attributes and constraints |
|---|---|
| payment_attempt | order, provider, tx_ref unique, provider_ref?, expected_minor, currency, state, verified_at?, applied_at?. At most one applied attempt per order. Preserve a duplicate success as a separate liability. |
| webhook_receipt | provider, delivery_key, received_at, payload_digest, encrypted minimal evidence, processed_at?. Unique provider + delivery_key. Also deduplicate by business effect. |
| refund | attempt, refund_ref unique, amount_minor, reason, state, provider_ref?, completed_at?. Sum of outstanding and completed refunds cannot exceed captured funds. |
| ticket | order_item unique, credential_digest unique, credential_ciphertext, state, issued_at, redeemed_at?, revoked_at?. Rotate on authorised reissue and invalidate the old credential. |
| scan | request_id unique, performance, ticket? for unknown attempts, staff, device, gate, result, scanned_at. At most one admitted scan per ticket. Never store a raw scan code. |
| stream_head | PK topic + aggregate_id, committed_revision. Topics are inventory, plan and order. |
| outbox_event | topic, aggregate_id, revision, kind, public or private payload, occurred_at, available_at, lease_until?, attempts, delivered_at?. Unique topic + aggregate + revision. |
| request_receipt | PK actor + operation + idempotency_key, input_digest, outcome_ref, status, expires_at. Keep at least 24 h. Provider references and admission uniqueness persist beyond this window. |
| audit_event | actor, venue, target_type, target_id, action, reason, request_id, timestamp. Append only, no session tokens, guest email, QR or raw webhook data. |

## Integrity and access paths

- An available seat has no owner or deadline. A held row requires hold and deadline. A sold row references the corresponding sold item. A blocked row requires a reason. Other ownership fields must be null. Use composite foreign keys for performance and seat across quote, hold and item boundaries.
- Index performance by status and start, seat by section and row ordinal, availability by performance and status, held rows by deadline, invitations by verified member, and orders by organiser and creation time. Add partial indexes for pending attempts, due outbox jobs and active tickets.
- Pricing and policy changes create revisions. Totals equal the sum of line snapshots plus the displayed fee. Validate these cross-row rules in the transaction. No floating-point money. Historical sales survive seat release.
- Venue operations cannot silently block sold seats. Freeze a postponed performance, invalidate outstanding proposals for the old date and route confirmed orders to operator review. No automatic seat substitution.
- Partition or archive inventory only after measurement. The 29,280-seat fixture tests per-performance row counts and section summaries. Validate with database query plans in M2–M3.

**Design boundary** — This is a logical schema and constraint specification. Physical types, migrations, production retention durations and index measurements belong to implementation and pilot review.
