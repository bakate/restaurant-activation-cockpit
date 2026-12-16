CREATE TABLE "cockpit"."blocked_restaurants" (
	"restaurant_id" text PRIMARY KEY NOT NULL,
	"restaurant_name" text NOT NULL,
	"city" text NOT NULL,
	"signed_on" date NOT NULL,
	"days_since_signature" integer NOT NULL,
	"is_menu_missing" boolean NOT NULL,
	"is_bank_details_missing" boolean NOT NULL,
	"is_photos_missing" boolean NOT NULL
);
