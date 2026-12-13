import { randomUUID } from "node:crypto";

import type {
  ImportBatchRepository,
  RecordToStore,
  StoreImportBatchResult,
} from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import type { IngestionSource } from "#src/modules/ingestion/domain/ingested-record";

// The same semantics as the Drizzle adapter, checked by the same contract scenarios
// (import-batch-repository.contract.ts).
export class InMemoryImportBatchRepository implements ImportBatchRepository {
  private readonly payloadHashBySourceAndKey = new Map<string, string>();

  async store({
    source,
    records,
  }: {
    readonly source: IngestionSource;
    readonly records: ReadonlyArray<RecordToStore>;
  }): Promise<StoreImportBatchResult> {
    const existingPayloadHashByKey = new Map<string, string>();

    for (const { idempotencyKey, payloadHash } of records) {
      const storageKey = `${source}:${idempotencyKey}`;
      const existingPayloadHash =
        this.payloadHashBySourceAndKey.get(storageKey);

      if (existingPayloadHash === undefined) {
        this.payloadHashBySourceAndKey.set(storageKey, payloadHash);
      } else {
        existingPayloadHashByKey.set(idempotencyKey, existingPayloadHash);
      }
    }

    return { importBatchId: randomUUID(), existingPayloadHashByKey };
  }
}
