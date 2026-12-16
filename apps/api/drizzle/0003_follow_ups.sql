CREATE TABLE "cockpit"."activation_score_reason_catalog" (
	"reason" text PRIMARY KEY NOT NULL,
	"weight" integer NOT NULL,
	"action" text NOT NULL,
	"computed_by" text NOT NULL,
	CONSTRAINT "activation_score_reason_catalog_computed_by_check" CHECK ("cockpit"."activation_score_reason_catalog"."computed_by" in ('dbt', 'api'))
);
--> statement-breakpoint
CREATE TABLE "cockpit"."follow_ups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"restaurant_id" text NOT NULL,
	"account_manager_id" text NOT NULL,
	"type" text NOT NULL,
	"outcome" text NOT NULL,
	"note" text NOT NULL,
	"followed_up_at" timestamp with time zone NOT NULL,
	CONSTRAINT "follow_ups_type_check" CHECK ("cockpit"."follow_ups"."type" in ('call', 'email')),
	CONSTRAINT "follow_ups_outcome_check" CHECK ("cockpit"."follow_ups"."outcome" in ('reached', 'not_reached'))
);
--> statement-breakpoint
CREATE INDEX "follow_ups_restaurant_id_index" ON "cockpit"."follow_ups" USING btree ("restaurant_id");