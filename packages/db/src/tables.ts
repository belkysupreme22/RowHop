import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true }).notNull();
export const events = pgTable(
  "event",
  {
    id: uuid().primaryKey(),
    title: text().notNull(),
    kind: text().notNull(),
    description: text().notNull(),
    poster: text().notNull(),
  },
  (t) => [check("event_kind", sql`${t.kind} in ('cinema','football')`)],
);
export const plans = pgTable("plan", {
  id: uuid().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id),
  performanceId: uuid("performance_id").references(() => shows.id),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  linkNonce: uuid("link_nonce").defaultRandom().notNull(),
  tokenDigest: text("token_digest").unique().notNull(),
  expiresAt: instant("expires_at"),
  version: integer().notNull().default(1),
});
export const members = pgTable(
  "participant",
  {
    id: uuid().primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    displayName: text("display_name").notNull().default("Guest"),
    role: text().notNull().default("friend"),
    vote: text().notNull().default("waiting"),
    seatId: uuid("seat_id"),
    price: integer(),
    email: text().notNull(),
    userId: text("user_id"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    unique().on(t.planId, t.email),
    unique().on(t.planId, t.userId),
    check("member_role", sql`${t.role} in ('friend','organiser','extra')`),
    check("member_vote", sql`${t.vote} in ('waiting','going','declined')`),
    uniqueIndex("assigned_seat").on(t.planId, t.seatId).where(sql`revoked_at is null`),
  ],
);
export const claims = pgTable(
  "claim_receipt",
  {
    actor: text().notNull(),
    key: uuid().notNull(),
    tokenDigest: text("token_digest").notNull(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
  },
  (t) => [primaryKey({ columns: [t.actor, t.key] })],
);
export const grants = pgTable(
  "operator_grant",
  { userId: text("user_id").notNull(), venueId: uuid("venue_id").notNull() },
  (t) => [primaryKey({ columns: [t.userId, t.venueId] })],
);
export const streams = pgTable(
  "outbox_event",
  {
    topic: text().notNull(),
    resourceId: uuid("resource_id").notNull(),
    revision: integer().notNull(),
    payload: jsonb().notNull(),
    createdAt: instant("created_at").defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.topic, t.resourceId, t.revision] })],
);
export const workers = pgTable("worker_heartbeat", {
  name: text().primaryKey(),
  seenAt: instant("seen_at"),
});

export const layouts = pgTable(
  "cinema_layout",
  {
    id: uuid().primaryKey(),
    venue: uuid().notNull(),
    revision: integer().notNull(),
    manifest: text().notNull(),
  },
  (t) => [unique().on(t.venue, t.revision)],
);
export const shows = pgTable(
  "performance",
  {
    id: uuid().defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    layoutId: uuid("layout_id")
      .notNull()
      .references(() => layouts.id),
    startsAt: instant("starts_at"),
    salesClose: instant("sales_close"),
    revision: integer().notNull().default(0),
    terms: integer().notNull().default(1),
    status: text().notNull().default("open"),
  },
  (t) => [
    unique().on(t.layoutId, t.startsAt),
    check("sales_window", sql`${t.salesClose}<=${t.startsAt}`),
  ],
);
export const quotes = pgTable(
  "quote",
  {
    id: uuid().defaultRandom().primaryKey(),
    actor: text().notNull(),
    key: uuid().notNull(),
    performanceId: uuid("performance_id")
      .notNull()
      .references(() => shows.id),
    planId: uuid("plan_id").references(() => plans.id),
    planVersion: integer("plan_version"),
    lines: jsonb().notNull(),
    terms: integer().notNull(),
    expiresAt: instant("expires_at"),
  },
  (t) => [
    unique().on(t.actor, t.key),
    check("party", sql`jsonb_array_length(${t.lines}) between 1 and 6`),
  ],
);
export const holds = pgTable(
  "seat_hold",
  {
    id: uuid().defaultRandom().primaryKey(),
    quoteId: uuid("quote_id")
      .notNull()
      .unique()
      .references(() => quotes.id),
    actor: text().notNull(),
    key: uuid().notNull(),
    performanceId: uuid("performance_id")
      .notNull()
      .references(() => shows.id),
    expiresAt: instant("expires_at"),
    state: text().notNull().default("active"),
    releaseKey: uuid("release_key"),
  },
  (t) => [
    unique().on(t.actor, t.key),
    unique().on(t.actor, t.releaseKey),
    unique().on(t.performanceId, t.id),
    check("hold_state", sql`${t.state} in ('active','released','expired','consumed')`),
    index("hold_deadline").on(t.expiresAt).where(sql`state='active'`),
  ],
);
export const inventory = pgTable(
  "performance_seat",
  {
    sectionId: uuid("section_id").notNull().default("10000000-0000-4000-8000-000000000032"),
    performanceId: uuid("performance_id")
      .notNull()
      .references(() => shows.id),
    id: uuid().notNull(),
    label: text().notNull(),
    price: integer().notNull(),
    status: text().notNull(),
    holdId: uuid("hold_id"),
  },
  (t) => [
    index("section_inventory").on(t.performanceId, t.sectionId, t.id),
    primaryKey({ columns: [t.performanceId, t.id] }),
    unique().on(t.performanceId, t.label),
    foreignKey({
      columns: [t.performanceId, t.holdId],
      foreignColumns: [holds.performanceId, holds.id],
    }),
    check(
      "valid_inventory",
      sql`${t.price}>=0 and ${t.status} in ('available','held','sold','blocked') and (${t.status}='held')=(${t.holdId} is not null)`,
    ),
  ],
);

export const groupCommands = pgTable(
  "group_command",
  {
    actor: text().notNull(),
    key: uuid().notNull(),
    fingerprint: text().notNull(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
  },
  (t) => [primaryKey({ columns: [t.actor, t.key] })],
);

export const orders = pgTable(
  "booking_order",
  {
    id: uuid().primaryKey().defaultRandom(),
    holdId: uuid("hold_id")
      .notNull()
      .unique()
      .references(() => holds.id),
    total: integer().notNull(),
    revision: integer().notNull().default(1),
    createdAt: instant("created_at").defaultNow(),
  },
  (t) => [check("positive_total", sql`${t.total}>0`)],
);
export const attempts = pgTable(
  "payment_attempt",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    state: text().notNull().default("pending"),
    createdAt: instant("created_at").defaultNow(),
  },
  (t) => [
    check("attempt_state", sql`${t.state} in ('pending','declined','verified','review')`),
    uniqueIndex("one_pending_payment").on(t.orderId).where(sql`state='pending'`),
    uniqueIndex("one_applied_payment").on(t.orderId).where(sql`state='verified'`),
  ],
);
export const checkoutCommands = pgTable(
  "checkout_command",
  {
    actor: text().notNull(),
    key: uuid().notNull(),
    payload: text().notNull(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    attemptId: uuid("attempt_id").references(() => attempts.id),
  },
  (t) => [primaryKey({ columns: [t.actor, t.key] })],
);
// The sandbox provider ledger is separate from RowHop's accepted payment state.
export const results = pgTable(
  "sandbox_result",
  {
    id: uuid().primaryKey().defaultRandom(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id),
    reference: uuid().notNull(),
    merchant: text().notNull(),
    currency: text().notNull(),
    amount: integer().notNull(),
    outcome: text().notNull(),
    readyAt: instant("ready_at"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    index("due_results").on(t.readyAt).where(sql`processed_at is null`),
    check("result_state", sql`${t.outcome} in ('success','decline')`),
  ],
);
export const receipts = pgTable("webhook_receipt", {
  id: uuid().primaryKey(),
  attemptId: uuid("attempt_id")
    .notNull()
    .references(() => attempts.id),
  digest: text().notNull(),
  receivedAt: instant("received_at").defaultNow(),
});
export const refunds = pgTable(
  "refund_case",
  {
    id: uuid().primaryKey().defaultRandom(),
    resultId: uuid("result_id")
      .notNull()
      .unique()
      .references(() => results.id),
    reason: text().notNull(),
    state: text().notNull().default("requested"),
    createdAt: instant("created_at").defaultNow(),
    updatedAt: instant("updated_at").defaultNow(),
  },
  (t) => [check("refund_state", sql`${t.state} in ('requested','pending','succeeded','failed')`)],
);
export const simulatedRefunds = pgTable("sandbox_refund", {
  caseId: uuid("case_id")
    .primaryKey()
    .references(() => refunds.id),
  amount: integer().notNull(),
  outcome: text().notNull().default("succeeded"),
  readyAt: instant("ready_at"),
});
export const tickets = pgTable(
  "ticket",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    performanceId: uuid("performance_id").notNull(),
    seatId: uuid("seat_id").notNull(),
    holder: text().notNull(),
    state: text().notNull().default("valid"),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    credentialDigest: text("credential_digest").unique(),
  },
  (t) => [
    uniqueIndex("one_live_ticket").on(t.performanceId, t.seatId).where(sql`state<>'revoked'`),
    check(
      "ticket_lifecycle",
      sql`${t.state} in ('valid','suspended','redeemed','revoked') and (${t.state}='redeemed')=(${t.redeemedAt} is not null)`,
    ),
    foreignKey({
      columns: [t.performanceId, t.seatId],
      foreignColumns: [inventory.performanceId, inventory.id],
    }),
  ],
);
export const gateGrants = pgTable(
  "gate_grant",
  {
    userId: text("user_id").notNull(),
    performanceId: uuid("performance_id")
      .notNull()
      .references(() => shows.id),
    gate: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.performanceId, t.gate] })],
);
export const cancellations = pgTable(
  "cancellation",
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    reason: text().notNull(),
    state: text().notNull().default("requested"),
    createdAt: instant("created_at").defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("one_open_cancellation").on(t.orderId).where(sql`state<>'denied'`),
    check("cancellation_state", sql`${t.state} in ('requested','approved','denied')`),
  ],
);
export const actions = pgTable(
  "venue_action",
  {
    id: uuid().primaryKey().defaultRandom(),
    actor: text(),
    key: uuid(),
    action: text().notNull(),
    fingerprint: text(),
    performanceId: uuid("performance_id"),
    ticketId: uuid("ticket_id"),
    deviceId: uuid("device_id"),
    gate: text(),
    reason: text(),
    result: text().notNull(),
    response: jsonb(),
    createdAt: instant("created_at").defaultNow(),
  },
  (t) => [
    unique().on(t.actor, t.key),
    uniqueIndex("admit_once").on(t.ticketId).where(sql`result='admit'`),
    index("show_audit").on(t.performanceId, t.createdAt),
  ],
);
