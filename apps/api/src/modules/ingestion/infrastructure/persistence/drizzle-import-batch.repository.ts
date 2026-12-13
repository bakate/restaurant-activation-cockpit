import { and, eq, inArray } from "drizzle-orm";

import type {
  ImportBatchRepository,
  RecordToStore,
  StoreImportBatchResult,
} from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import type { IngestionSource } from "#src/modules/ingestion/domain/ingested-record";
import type { Database } from "#src/shared/infrastructure/database/database.module";
import { importBatchesTable, importRecordsTable } from "./import-batch.table";

export class DrizzleImportBatchRepository implements ImportBatchRepository {
  constructor(private readonly database: Database) {}

  store({
    source,
    receivedAt,
    recordCount,
    records,
  }: {
    readonly source: IngestionSource;
    readonly receivedAt: Temporal.Instant;
    readonly recordCount: number;
    readonly records: ReadonlyArray<RecordToStore>;
  }): Promise<StoreImportBatchResult> {
    return this.database.transaction(async (transaction) => {
      const [importBatch] = await transaction
        .insert(importBatchesTable)
        .values({ source, receivedAt: receivedAt.toString(), recordCount })
        .returning({ id: importBatchesTable.id });

      if (importBatch === undefined) {
        throw new Error("The import batch was not inserted.");
      }

      if (records.length === 0) {
        return {
          importBatchId: importBatch.id,
          existingPayloadHashByKey: new Map(),
        };
      }

      // DO NOTHING never overwrites a stored record. A concurrent transaction inserting the same
      // key makes this statement wait for its outcome, so a retry racing its original is still
      // seen as a duplicate.
      const inserted = await transaction
        .insert(importRecordsTable)
        .values(
          records.map((record) => ({
            ...record,
            source,
            importBatchId: importBatch.id,
            receivedAt: receivedAt.toString(),
          })),
        )
        .onConflictDoNothing()
        .returning({ idempotencyKey: importRecordsTable.idempotencyKey });
      const insertedKeys = new Set(
        inserted.map(({ idempotencyKey }) => idempotencyKey),
      );
      const existingKeys = records
        .map(({ idempotencyKey }) => idempotencyKey)
        .filter((idempotencyKey) => !insertedKeys.has(idempotencyKey));

      if (existingKeys.length === 0) {
        return {
          importBatchId: importBatch.id,
          existingPayloadHashByKey: new Map(),
        };
      }

      const existing = await transaction
        .select({
          idempotencyKey: importRecordsTable.idempotencyKey,
          payloadHash: importRecordsTable.payloadHash,
        })
        .from(importRecordsTable)
        .where(
          and(
            eq(importRecordsTable.source, source),
            inArray(importRecordsTable.idempotencyKey, existingKeys),
          ),
        );

      return {
        importBatchId: importBatch.id,
        existingPayloadHashByKey: new Map(
          existing.map(({ idempotencyKey, payloadHash }) => [
            idempotencyKey,
            payloadHash,
          ]),
        ),
      };
    });
  }
}
