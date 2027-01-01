CREATE TABLE "payment_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attempt_state" CHECK ("payment_attempt"."state" in ('pending','declined','verified','review'))
);
--> statement-breakpoint
CREATE TABLE "checkout_command" (
	"actor" text NOT NULL,
	"key" uuid NOT NULL,
	"payload" text NOT NULL,
	"order_id" uuid NOT NULL,
	"attempt_id" uuid,
	CONSTRAINT "checkout_command_actor_key_pk" PRIMARY KEY("actor","key")
);
--> statement-breakpoint
CREATE TABLE "booking_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hold_id" uuid NOT NULL,
	"total" integer NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_order_hold_id_unique" UNIQUE("hold_id"),
	CONSTRAINT "positive_total" CHECK ("booking_order"."total">0)
);
--> statement-breakpoint
CREATE TABLE "webhook_receipt" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"digest" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refund_case" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"result_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"state" text DEFAULT 'requested' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refund_case_result_id_unique" UNIQUE("result_id"),
	CONSTRAINT "refund_state" CHECK ("refund_case"."state" in ('requested','pending','succeeded','failed'))
);
--> statement-breakpoint
CREATE TABLE "sandbox_result" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"reference" uuid NOT NULL,
	"merchant" text NOT NULL,
	"currency" text NOT NULL,
	"amount" integer NOT NULL,
	"outcome" text NOT NULL,
	"ready_at" timestamp with time zone NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "result_state" CHECK ("sandbox_result"."outcome" in ('success','decline'))
);
--> statement-breakpoint
CREATE TABLE "sandbox_refund" (
	"case_id" uuid PRIMARY KEY NOT NULL,
	"amount" integer NOT NULL,
	"outcome" text DEFAULT 'succeeded' NOT NULL,
	"ready_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"performance_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"holder" text NOT NULL,
	CONSTRAINT "ticket_performance_id_seat_id_unique" UNIQUE("performance_id","seat_id")
);
--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_order_id_booking_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."booking_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_command" ADD CONSTRAINT "checkout_command_order_id_booking_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."booking_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_command" ADD CONSTRAINT "checkout_command_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_order" ADD CONSTRAINT "booking_order_hold_id_seat_hold_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."seat_hold"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webhook_receipt" ADD CONSTRAINT "webhook_receipt_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund_case" ADD CONSTRAINT "refund_case_result_id_sandbox_result_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."sandbox_result"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sandbox_result" ADD CONSTRAINT "sandbox_result_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sandbox_refund" ADD CONSTRAINT "sandbox_refund_case_id_refund_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."refund_case"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_order_id_booking_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."booking_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_performance_id_seat_id_performance_seat_performance_id_id_fk" FOREIGN KEY ("performance_id","seat_id") REFERENCES "public"."performance_seat"("performance_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_pending_payment" ON "payment_attempt" USING btree ("order_id") WHERE state='pending';--> statement-breakpoint
CREATE UNIQUE INDEX "one_applied_payment" ON "payment_attempt" USING btree ("order_id") WHERE state='verified';--> statement-breakpoint
CREATE INDEX "due_results" ON "sandbox_result" USING btree ("ready_at") WHERE processed_at is null;