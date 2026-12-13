import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { ingestionSources } from "#src/modules/ingestion/domain/ingested-record";

// Timestamps cross this boundary as ISO strings: the domain keeps Temporal instants, never Date.
// The landing zone dbt reads: records exactly as received, append-only (ADR 0003).
export const rawSchema = pgSchema("raw");

export const importBatchesTable = rawSchema.table(
  "import_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source", { enum: ingestionSources }).notNull(),
    receivedAt: timestamp("received_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    recordCount: integer("record_count").notNull(),
  },
  (table) => [
    check("import_batches_record_count_check", sql`${table.recordCount} > 0`),
  ],
);

export const importRecordsTable = rawSchema.table(
  "import_records",
  {
    source: text("source", { enum: ingestionSources }).notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    importBatchId: uuid("import_batch_id")
      .notNull()
      .references(() => importBatchesTable.id, { onDelete: "restrict" }),
    payload: jsonb("payload").notNull(),
    payloadHash: text("payload_hash").notNull(),
    receivedAt: timestamp("received_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.idempotencyKey] }),
    index("import_records_import_batch_id_idx").on(table.importBatchId),
  ],
);
