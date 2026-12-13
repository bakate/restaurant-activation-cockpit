import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from "@nestjs/common";
import {
  bookingRecordSchema,
  bookingsPath,
} from "@workspace/ingestion-contract/booking";
import {
  type ImportBatchResponse,
  importRequestSchema,
} from "@workspace/ingestion-contract/import-batch";
import type { z } from "zod";

import { IngestImportBatchUseCase } from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import { ZodValidationPipe } from "#src/shared/presentation/zod-validation.pipe";
import { createImportIngestion } from "./import-batch-http";

// A booking made and a status reported later are two records: a no-show never updates its booking.
const ingestBookings = createImportIngestion({
  source: "bookings",
  schema: bookingRecordSchema,
  bookingStatusChangeOf: (record) =>
    record.type === "booking-status-changed"
      ? { bookedFor: Temporal.PlainDate.from(record.bookedFor) }
      : undefined,
});

// A request whose envelope is invalid is a 400 and stores nothing.
@Controller(bookingsPath)
export class BookingsController {
  constructor(
    @Inject(IngestImportBatchUseCase)
    private readonly ingestImportBatchUseCase: IngestImportBatchUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  importBookings(
    @Body(new ZodValidationPipe(importRequestSchema))
    request: z.infer<typeof importRequestSchema>,
  ): Promise<ImportBatchResponse> {
    return ingestBookings({
      ingestImportBatchUseCase: this.ingestImportBatchUseCase,
      records: request.records,
    });
  }
}
