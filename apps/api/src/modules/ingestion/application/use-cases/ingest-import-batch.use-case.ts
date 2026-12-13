import type {
  ImportBatchRepository,
  RecordToStore,
} from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import {
  hashPayload,
  type IngestionSource,
  type RecordPayload,
} from "#src/modules/ingestion/domain/ingested-record";
import type { Clock } from "#src/shared/application/ports/clock";

// The presentation layer parses each record against its source's contract before this use case.
export type IncomingRecord =
  | {
      readonly status: "valid";
      readonly idempotencyKey: string;
      readonly payload: RecordPayload;
    }
  | { readonly status: "invalid" };

export type RejectionReason = "INVALID_RECORD" | "IDEMPOTENCY_KEY_CONFLICT";

export type RecordVerdict =
  | { readonly outcome: "stored" }
  | { readonly outcome: "duplicate" }
  | { readonly outcome: "rejected"; readonly reason: RejectionReason };

export type JudgedRecord<TRecord extends IncomingRecord> = {
  readonly record: TRecord;
  readonly verdict: RecordVerdict;
};

export type IngestedImportBatch<TRecord extends IncomingRecord> = {
  readonly importBatch: {
    readonly id: string;
    readonly source: IngestionSource;
    readonly receivedAt: Temporal.Instant;
    readonly recordCount: number;
  };
  // Each incoming record comes back with its verdict, in the order received: a caller keeps what
  // it attached to a record (such as its field errors) without matching positions.
  readonly records: ReadonlyArray<JudgedRecord<TRecord>>;
};

type IngestImportBatchCommand<TRecord extends IncomingRecord> = {
  readonly source: IngestionSource;
  readonly records: ReadonlyArray<TRecord>;
};

type IngestImportBatchDependencies = {
  readonly importBatchRepository: ImportBatchRepository;
  readonly clock: Clock;
};

const invalidRecord: RecordVerdict = {
  outcome: "rejected",
  reason: "INVALID_RECORD",
};
const keyConflict: RecordVerdict = {
  outcome: "rejected",
  reason: "IDEMPOTENCY_KEY_CONFLICT",
};

// A repeat of a key inside the batch shares the fate of its first occurrence, seen as a replay.
const verdictOfRepeat = (first: RecordVerdict): RecordVerdict =>
  first.outcome === "stored" ? { outcome: "duplicate" } : first;

const toRecordToStore = (record: IncomingRecord): RecordToStore | null =>
  record.status === "valid"
    ? {
        idempotencyKey: record.idempotencyKey,
        payload: record.payload,
        payloadHash: hashPayload(record.payload),
      }
    : null;

// Stores what the source sends and judges each record on its own: stored, duplicate or
// rejected. It never decides which restaurant a record belongs to (ADR 0003).
export class IngestImportBatchUseCase {
  constructor(private readonly dependencies: IngestImportBatchDependencies) {}

  async execute<TRecord extends IncomingRecord>({
    source,
    records,
  }: IngestImportBatchCommand<TRecord>): Promise<IngestedImportBatch<TRecord>> {
    const { importBatchRepository, clock } = this.dependencies;
    const receivedAt = clock.now();
    const hashedRecords = records.map((record) => ({
      record,
      toStore: toRecordToStore(record),
    }));
    const firstOccurrenceByKey = new Map<string, RecordToStore>();

    for (const { toStore } of hashedRecords) {
      if (
        toStore !== null &&
        !firstOccurrenceByKey.has(toStore.idempotencyKey)
      ) {
        firstOccurrenceByKey.set(toStore.idempotencyKey, toStore);
      }
    }

    const { importBatchId, existingPayloadHashByKey } =
      await importBatchRepository.store({
        source,
        receivedAt,
        recordCount: records.length,
        records: [...firstOccurrenceByKey.values()],
      });

    const verdictOfFirstOccurrence = ({
      idempotencyKey,
      payloadHash,
    }: RecordToStore): RecordVerdict => {
      const existingPayloadHash = existingPayloadHashByKey.get(idempotencyKey);

      if (existingPayloadHash === undefined) {
        return { outcome: "stored" };
      }

      return existingPayloadHash === payloadHash
        ? { outcome: "duplicate" }
        : keyConflict;
    };

    const verdictOf = (toStore: RecordToStore | null): RecordVerdict => {
      if (toStore === null) {
        return invalidRecord;
      }

      const first = firstOccurrenceByKey.get(toStore.idempotencyKey);

      if (first === undefined || first === toStore) {
        return verdictOfFirstOccurrence(toStore);
      }

      return first.payloadHash === toStore.payloadHash
        ? verdictOfRepeat(verdictOfFirstOccurrence(first))
        : keyConflict;
    };

    return {
      importBatch: {
        id: importBatchId,
        source,
        receivedAt,
        recordCount: records.length,
      },
      records: hashedRecords.map(({ record, toStore }) => ({
        record,
        verdict: verdictOf(toStore),
      })),
    };
  }
}
