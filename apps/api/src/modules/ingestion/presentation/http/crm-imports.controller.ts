import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from "@nestjs/common";
import {
  crmImportsPath,
  crmRecordSchema,
} from "@workspace/ingestion-contract/crm-import";
import {
  type ImportBatchResponse,
  importRequestSchema,
} from "@workspace/ingestion-contract/import-batch";
import type { z } from "zod";

import { IngestImportBatchUseCase } from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import { ZodValidationPipe } from "#src/shared/presentation/zod-validation.pipe";
import { createImportIngestion } from "./import-batch-http";

// A signature and a cancellation are two records of one import: a cancellation never updates its
// signature.
const ingestCrmImport = createImportIngestion({
  source: "crm",
  schema: crmRecordSchema,
});

// A request whose envelope is invalid is a 400 and stores nothing.
@Controller(crmImportsPath)
export class CrmImportsController {
  constructor(
    @Inject(IngestImportBatchUseCase)
    private readonly ingestImportBatchUseCase: IngestImportBatchUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  importCrm(
    @Body(new ZodValidationPipe(importRequestSchema))
    request: z.infer<typeof importRequestSchema>,
  ): Promise<ImportBatchResponse> {
    return ingestCrmImport({
      ingestImportBatchUseCase: this.ingestImportBatchUseCase,
      records: request.records,
    });
  }
}
