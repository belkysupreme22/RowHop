CREATE TABLE "seat_hold" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"key" uuid NOT NULL,
	"performance_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"release_key" uuid,
	CONSTRAINT "seat_hold_quote_id_unique" UNIQUE("quote_id"),
	CONSTRAINT "seat_hold_actor_key_unique" UNIQUE("actor","key"),
	CONSTRAINT "seat_hold_actor_release_key_unique" UNIQUE("actor","release_key"),
	CONSTRAINT "seat_hold_performance_id_id_unique" UNIQUE("performance_id","id"),
	CONSTRAINT "hold_state" CHECK ("seat_hold"."state" in ('active','released','expired','consumed'))
);
--> statement-breakpoint
CREATE TABLE "performance_seat" (
	"performance_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"label" text NOT NULL,
	"price" integer NOT NULL,
	"status" text NOT NULL,
	"hold_id" uuid,
	CONSTRAINT "performance_seat_performance_id_id_pk" PRIMARY KEY("performance_id","id"),
	CONSTRAINT "performance_seat_performance_id_label_unique" UNIQUE("performance_id","label"),
	CONSTRAINT "valid_inventory" CHECK ("performance_seat"."price">=0 and "performance_seat"."status" in ('available','held','sold','blocked') and ("performance_seat"."status"='held')=("performance_seat"."hold_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "cinema_layout" (
	"id" uuid PRIMARY KEY NOT NULL,
	"venue" uuid NOT NULL,
	"revision" integer NOT NULL,
	"manifest" text NOT NULL,
	CONSTRAINT "cinema_layout_venue_revision_unique" UNIQUE("venue","revision")
);
--> statement-breakpoint
CREATE TABLE "quote" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text NOT NULL,
	"key" uuid NOT NULL,
	"performance_id" uuid NOT NULL,
	"lines" jsonb NOT NULL,
	"terms" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "quote_actor_key_unique" UNIQUE("actor","key"),
	CONSTRAINT "party" CHECK (jsonb_array_length("quote"."lines") between 1 and 6)
);
--> statement-breakpoint
CREATE TABLE "performance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"layout_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"sales_close" timestamp with time zone NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"terms" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	CONSTRAINT "performance_layout_id_starts_at_unique" UNIQUE("layout_id","starts_at"),
	CONSTRAINT "sales_window" CHECK ("performance"."sales_close"<="performance"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "seat_hold" ADD CONSTRAINT "seat_hold_quote_id_quote_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quote"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_hold" ADD CONSTRAINT "seat_hold_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance_seat" ADD CONSTRAINT "performance_seat_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance_seat" ADD CONSTRAINT "performance_seat_performance_id_hold_id_seat_hold_performance_id_id_fk" FOREIGN KEY ("performance_id","hold_id") REFERENCES "public"."seat_hold"("performance_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_performance_id_performance_id_fk" FOREIGN KEY ("performance_id") REFERENCES "public"."performance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance" ADD CONSTRAINT "performance_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance" ADD CONSTRAINT "performance_layout_id_cinema_layout_id_fk" FOREIGN KEY ("layout_id") REFERENCES "public"."cinema_layout"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hold_deadline" ON "seat_hold" USING btree ("expires_at") WHERE state='active';