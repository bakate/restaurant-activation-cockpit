import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from "@nestjs/common";
import { bookingsPath } from "@workspace/ingestion-contract/booking";
import {
  type ImportBatchResponse,
  importRequestSchema,
} from "@workspace/ingestion-contract/import-batch";
import type { z } from "zod";

import { IngestImportBatchUseCase } from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import { ingestionBySource } from "#src/modules/ingestion/presentation/source-ingestions";
import { ZodValidationPipe } from "#src/shared/presentation/zod-validation.pipe";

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
    return ingestionBySource.bookings({
      ingestImportBatchUseCase: this.ingestImportBatchUseCase,
      records: request.records,
    });
  }
}
