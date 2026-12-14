import { Module } from "@nestjs/common";

import { CLOCK, type Clock } from "#src/shared/application/ports/clock";
import {
  DATABASE,
  type Database,
} from "#src/shared/infrastructure/database/database.module";
import {
  IMPORT_BATCH_REPOSITORY,
  type ImportBatchRepository,
} from "./application/ports/import-batch-repository.port";
import { IngestImportBatchUseCase } from "./application/use-cases/ingest-import-batch.use-case";
import { DrizzleImportBatchRepository } from "./infrastructure/persistence/drizzle-import-batch.repository";
import { BackOfficeEventsController } from "./presentation/http/back-office-events.controller";
import { BookingsController } from "./presentation/http/bookings.controller";
import { CrmImportsController } from "./presentation/http/crm-imports.controller";

@Module({
  controllers: [
    CrmImportsController,
    BackOfficeEventsController,
    BookingsController,
  ],
  providers: [
    {
      provide: IMPORT_BATCH_REPOSITORY,
      inject: [DATABASE],
      useFactory: (database: Database): ImportBatchRepository =>
        new DrizzleImportBatchRepository(database),
    },
    {
      provide: IngestImportBatchUseCase,
      inject: [IMPORT_BATCH_REPOSITORY, CLOCK],
      useFactory: (
        importBatchRepository: ImportBatchRepository,
        clock: Clock,
      ) => new IngestImportBatchUseCase({ importBatchRepository, clock }),
    },
  ],
})
export class IngestionModule {}
