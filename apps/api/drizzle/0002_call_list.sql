CREATE TABLE "cockpit"."activation_score_reasons" (
	"restaurant_id" text NOT NULL,
	"reason" text NOT NULL,
	"weight" integer NOT NULL,
	"explanation" text NOT NULL,
	"action" text NOT NULL,
	"facts" jsonb NOT NULL,
	CONSTRAINT "activation_score_reasons_restaurant_id_reason_pk" PRIMARY KEY("restaurant_id","reason")
);
--> statement-breakpoint
CREATE TABLE "cockpit"."call_list_candidates" (
	"restaurant_id" text PRIMARY KEY NOT NULL,
	"account_manager_id" text NOT NULL,
	"restaurant_name" text NOT NULL,
	"area" text NOT NULL,
	"went_live_on" date NOT NULL,
	"days_since_live" integer NOT NULL,
	"activation_state" text NOT NULL,
	"is_activation_provisional" boolean NOT NULL,
	"activation_score" integer NOT NULL,
	"reason_count" integer NOT NULL,
	"commitment_ends_on" date NOT NULL,
	"days_left_in_commitment" integer NOT NULL,
	CONSTRAINT "call_list_candidates_activation_state_check" CHECK ("cockpit"."call_list_candidates"."activation_state" in ('activated', 'not_activated'))
);
--> statement-breakpoint
CREATE TABLE "cockpit"."similar_restaurants" (
	"restaurant_id" text PRIMARY KEY NOT NULL,
	"area" text NOT NULL,
	"similar_restaurant_count" integer NOT NULL,
	"has_enough_similar_restaurants" boolean NOT NULL,
	"median_photo_count" double precision,
	"median_weekend_slot_count" double precision,
	"median_seated_booking_count" double precision
);
--> statement-breakpoint
CREATE INDEX "call_list_candidates_account_manager_id_index" ON "cockpit"."call_list_candidates" USING btree ("account_manager_id");--> statement-breakpoint
CREATE INDEX "restaurant_activations_account_manager_id_index" ON "cockpit"."restaurant_activations" USING btree ("account_manager_id");