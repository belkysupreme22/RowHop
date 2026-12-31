CREATE TABLE "claim_receipt" (
	"actor" text NOT NULL,
	"key" uuid NOT NULL,
	"token_digest" text NOT NULL,
	"member_id" uuid NOT NULL,
	CONSTRAINT "claim_receipt_actor_key_pk" PRIMARY KEY("actor","key")
);
--> statement-breakpoint
CREATE TABLE "event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"poster" text NOT NULL,
	CONSTRAINT "event_kind" CHECK ("event"."kind" in ('cinema','football'))
);
--> statement-breakpoint
CREATE TABLE "operator_grant" (
	"user_id" text NOT NULL,
	"venue_id" uuid NOT NULL,
	CONSTRAINT "operator_grant_user_id_venue_id_pk" PRIMARY KEY("user_id","venue_id")
);
--> statement-breakpoint
CREATE TABLE "participant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"plan_id" uuid NOT NULL,
	"email" text NOT NULL,
	"user_id" text,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "participant_plan_id_email_unique" UNIQUE("plan_id","email"),
	CONSTRAINT "participant_plan_id_user_id_unique" UNIQUE("plan_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "plan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"token_digest" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "plan_token_digest_unique" UNIQUE("token_digest")
);
--> statement-breakpoint
CREATE TABLE "outbox_event" (
	"topic" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_event_topic_resource_id_revision_pk" PRIMARY KEY("topic","resource_id","revision")
);
--> statement-breakpoint
CREATE TABLE "worker_heartbeat" (
	"name" text PRIMARY KEY NOT NULL,
	"seen_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "claim_receipt" ADD CONSTRAINT "claim_receipt_member_id_participant_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."participant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan" ADD CONSTRAINT "plan_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE no action ON UPDATE no action;