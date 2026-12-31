import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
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
    email: text().notNull(),
    userId: text("user_id"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [unique().on(t.planId, t.email), unique().on(t.planId, t.userId)],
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
