CREATE SCHEMA "raw";
--> statement-breakpoint
CREATE TABLE "raw"."import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"record_count" integer NOT NULL,
	CONSTRAINT "import_batches_record_count_check" CHECK ("raw"."import_batches"."record_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "raw"."import_records" (
	"source" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"import_batch_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	CONSTRAINT "import_records_source_idempotency_key_pk" PRIMARY KEY("source","idempotency_key")
);
--> statement-breakpoint
ALTER TABLE "raw"."import_records" ADD CONSTRAINT "import_records_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "raw"."import_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_records_import_batch_id_idx" ON "raw"."import_records" USING btree ("import_batch_id");