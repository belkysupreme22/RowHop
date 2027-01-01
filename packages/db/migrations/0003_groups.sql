CREATE TABLE "group_command" (
	"actor" text NOT NULL,
	"key" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"plan_id" uuid NOT NULL,
	CONSTRAINT "group_command_actor_key_pk" PRIMARY KEY("actor","key")
);
--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "display_name" text DEFAULT 'Guest' NOT NULL;--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "role" text DEFAULT 'friend' NOT NULL;--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "vote" text DEFAULT 'waiting' NOT NULL;--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "seat_id" uuid;--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "price" integer;--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "performance_id" uuid;--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quote" ADD COLUMN "plan_id" uuid;--> statement-breakpoint
ALTER TABLE "quote" ADD COLUMN "plan_version" integer;--> statement-breakpoint
ALTER TABLE "group_command" ADD CONSTRAINT "group_command_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan" ADD CONSTRAINT "plan_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assigned_seat" ON "participant" USING btree ("plan_id","seat_id") WHERE revoked_at is null;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "member_role" CHECK ("participant"."role" in ('friend','organiser','extra'));--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "member_vote" CHECK ("participant"."vote" in ('waiting','going','declined'));