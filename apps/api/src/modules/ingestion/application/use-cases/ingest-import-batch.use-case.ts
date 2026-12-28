import type { IngestionSource } from "@workspace/ingestion-contract/import-batch";

import type {
  ImportBatchRepository,
  RecordToStore,
} from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import { isReportedTooLate } from "#src/modules/ingestion/domain/booking-status-change";
import {
  hashPayload,
  type RecordPayload,
} from "#src/modules/ingestion/domain/ingested-record";
import type { Clock } from "#src/shared/application/ports/clock";

// The presentation layer parses each record against its source's contract before this use case.
export type IncomingRecord =
  | {
      readonly status: "valid";
      readonly idempotencyKey: string;
      readonly payload: RecordPayload;
      // Set for a booking status change only: its status is judged against its booked date.
      readonly bookingStatusChange?: { readonly bookedFor: Temporal.PlainDate };
    }
  | { readonly status: "invalid" };

export type RejectionReason =
  "INVALID_RECORD" | "LATE_BOOKING_STATUS" | "IDEMPOTENCY_KEY_CONFLICT";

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

const keyConflict: RecordVerdict = {
  outcome: "rejected",
  reason: "IDEMPOTENCY_KEY_CONFLICT",
};

// A repeat of a key inside the batch shares the fate of its first occurrence, seen as a replay.
const verdictOfRepeat = (first: RecordVerdict): RecordVerdict =>
  first.outcome === "stored" ? { outcome: "duplicate" } : first;

// A record is either rejected on its own, before storage, or sent to storage.
type ScreenedRecord =
  { readonly toStore: RecordToStore } | { readonly rejection: RejectionReason };

const screen = ({
  record,
  receivedAt,
}: {
  readonly record: IncomingRecord;
  readonly receivedAt: Temporal.Instant;
}): ScreenedRecord => {
  if (record.status === "invalid") {
    return { rejection: "INVALID_RECORD" };
  }

  const { idempotencyKey, payload, bookingStatusChange } = record;

  if (
    bookingStatusChange !== undefined &&
    isReportedTooLate({ bookedFor: bookingStatusChange.bookedFor, receivedAt })
  ) {
    return { rejection: "LATE_BOOKING_STATUS" };
  }

  return {
    toStore: { idempotencyKey, payload, payloadHash: hashPayload(payload) },
  };
};

// Stores what the source sends and judges each record on its own: stored, duplicate or
// rejected. A booking status reported more than 7 days after its booked date is rejected, so a
// late status never lands. It never decides which restaurant a record belongs to (ADR 0003).
export class IngestImportBatchUseCase {
  constructor(private readonly dependencies: IngestImportBatchDependencies) {}

  async execute<TRecord extends IncomingRecord>({
    source,
    records,
  }: IngestImportBatchCommand<TRecord>): Promise<IngestedImportBatch<TRecord>> {
    const { importBatchRepository, clock } = this.dependencies;
    const receivedAt = clock.now();
    const screenedRecords = records.map((record) => ({
      record,
      screened: screen({ record, receivedAt }),
    }));
    const firstOccurrenceByKey = new Map<string, RecordToStore>();

    for (const { screened } of screenedRecords) {
      if (
        "toStore" in screened &&
        !firstOccurrenceByKey.has(screened.toStore.idempotencyKey)
      ) {
        firstOccurrenceByKey.set(
          screened.toStore.idempotencyKey,
          screened.toStore,
        );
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

    const verdictOf = (screened: ScreenedRecord): RecordVerdict => {
      if ("rejection" in screened) {
        return { outcome: "rejected", reason: screened.rejection };
      }

      const { toStore } = screened;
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
      records: screenedRecords.map(({ record, screened }) => ({
        record,
        verdict: verdictOf(screened),
      })),
    };
  }
}
