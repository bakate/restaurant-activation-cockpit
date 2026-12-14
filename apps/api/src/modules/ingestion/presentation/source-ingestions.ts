import { backOfficeEventRecordSchema } from "@workspace/ingestion-contract/back-office-event";
import { bookingRecordSchema } from "@workspace/ingestion-contract/booking";
import { crmRecordSchema } from "@workspace/ingestion-contract/crm-import";
import type { IngestionSource } from "@workspace/ingestion-contract/import-batch";

import { createImportIngestion } from "#src/modules/ingestion/presentation/http/import-batch-http";

// How each source's records are parsed and judged, whether they arrive over HTTP or from the
// backfill: one path, so a backfilled record lands exactly as the same record sent to the API.
export const ingestionBySource = {
  // A signature and a cancellation are two records of one import: a cancellation never updates
  // its signature.
  crm: createImportIngestion({ source: "crm", schema: crmRecordSchema }),
  "back-office": createImportIngestion({
    source: "back-office",
    schema: backOfficeEventRecordSchema,
  }),
  // A booking made and a status reported later are two records: a no-show never updates its
  // booking.
  bookings: createImportIngestion({
    source: "bookings",
    schema: bookingRecordSchema,
    bookingStatusChangeOf: (record) =>
      record.type === "booking-status-changed"
        ? { bookedFor: Temporal.PlainDate.from(record.bookedFor) }
        : undefined,
  }),
} as const satisfies Record<IngestionSource, unknown>;
