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
