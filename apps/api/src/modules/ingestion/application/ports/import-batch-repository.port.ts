import type { IngestionSource } from "@workspace/ingestion-contract/import-batch";

import type { RecordPayload } from "#src/modules/ingestion/domain/ingested-record";

export type RecordToStore = {
  readonly idempotencyKey: string;
  readonly payload: RecordPayload;
  readonly payloadHash: string;
};

export type StoreImportBatchResult = {
  readonly importBatchId: string;
  // The keys already stored before this batch, with the hash of their stored payload.
  // A record whose key is here was not written: a stored record is never overwritten.
  readonly existingPayloadHashByKey: ReadonlyMap<string, string>;
};

export type ImportBatchRepository = {
  // Stores the batch and its new records in one transaction.
  store(params: {
    readonly source: IngestionSource;
    readonly receivedAt: Temporal.Instant;
    readonly recordCount: number;
    readonly records: ReadonlyArray<RecordToStore>;
  }): Promise<StoreImportBatchResult>;
};

export const IMPORT_BATCH_REPOSITORY = Symbol("IMPORT_BATCH_REPOSITORY");
