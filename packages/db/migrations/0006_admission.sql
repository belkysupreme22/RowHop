CREATE TABLE "venue_action" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text,
	"key" uuid,
	"action" text NOT NULL,
	"fingerprint" text,
	"performance_id" uuid,
	"ticket_id" uuid,
	"device_id" uuid,
	"gate" text,
	"reason" text,
	"result" text NOT NULL,
	"response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venue_action_actor_key_unique" UNIQUE("actor","key")
);
--> statement-breakpoint
CREATE TABLE "cancellation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"state" text DEFAULT 'requested' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "cancellation_state" CHECK ("cancellation"."state" in ('requested','approved','denied'))
);
--> statement-breakpoint
CREATE TABLE "gate_grant" (
	"user_id" text NOT NULL,
	"performance_id" uuid NOT NULL,
	"gate" text NOT NULL,
	CONSTRAINT "gate_grant_user_id_performance_id_gate_pk" PRIMARY KEY("user_id","performance_id","gate")
);
--> statement-breakpoint
ALTER TABLE "ticket" DROP CONSTRAINT "ticket_performance_id_seat_id_unique";--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "state" text DEFAULT 'valid' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "redeemed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "credential_digest" text;--> statement-breakpoint
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_order_id_booking_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."booking_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_grant" ADD CONSTRAINT "gate_grant_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admit_once" ON "venue_action" USING btree ("ticket_id") WHERE result='admit';--> statement-breakpoint
CREATE INDEX "show_audit" ON "venue_action" USING btree ("performance_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_cancellation" ON "cancellation" USING btree ("order_id") WHERE state<>'denied';--> statement-breakpoint
CREATE UNIQUE INDEX "one_live_ticket" ON "ticket" USING btree ("performance_id","seat_id") WHERE state<>'revoked';--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_credential_digest_unique" UNIQUE("credential_digest");--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_lifecycle" CHECK ("ticket"."state" in ('valid','suspended','redeemed','revoked') and ("ticket"."state"='redeemed')=("ticket"."redeemed_at" is not null));