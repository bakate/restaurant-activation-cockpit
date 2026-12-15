CREATE SCHEMA "cockpit";
--> statement-breakpoint
CREATE TABLE "cockpit"."cohort_activations" (
	"cohort_month" date PRIMARY KEY NOT NULL,
	"live_restaurant_count" integer NOT NULL,
	"activated_count" integer NOT NULL,
	"activation_rate" numeric(5, 4) NOT NULL,
	"churned_count" integer NOT NULL,
	"is_provisional" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cockpit"."quarantine_counts" (
	"quarantine_reason" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"quarantined_record_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cockpit"."restaurant_activations" (
	"restaurant_id" text PRIMARY KEY NOT NULL,
	"crm_account_id" text NOT NULL,
	"account_manager_id" text NOT NULL,
	"restaurant_name" text NOT NULL,
	"city" text NOT NULL,
	"postal_code" text NOT NULL,
	"signed_on" date NOT NULL,
	"went_live_on" date NOT NULL,
	"cohort_month" date NOT NULL,
	"days_since_live" integer NOT NULL,
	"seated_booking_count" integer NOT NULL,
	"activation_state" text NOT NULL,
	"is_activation_provisional" boolean NOT NULL,
	"churned_on" date,
	"is_churned" boolean NOT NULL,
	CONSTRAINT "restaurant_activations_activation_state_check" CHECK ("cockpit"."restaurant_activations"."activation_state" in ('activated', 'not_activated'))
);
--> statement-breakpoint
CREATE TABLE "cockpit"."syncs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	"as_of_day" date,
	"restaurant_count" integer NOT NULL,
	"cohort_count" integer NOT NULL,
	"changed_row_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cockpit"."threshold_validations" (
	"cohort_month" date PRIMARY KEY NOT NULL,
	"activated_count" integer NOT NULL,
	"activated_churned_count" integer NOT NULL,
	"activated_churn_rate" numeric(5, 4),
	"not_activated_count" integer NOT NULL,
	"not_activated_churned_count" integer NOT NULL,
	"not_activated_churn_rate" numeric(5, 4),
	"churn_rate_gap" numeric(5, 4),
	"is_final" boolean NOT NULL
);
