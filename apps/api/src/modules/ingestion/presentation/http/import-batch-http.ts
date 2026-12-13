import {
  type ImportBatchResponse,
  type IngestionSource,
  idempotencyKeySchema,
} from "@workspace/ingestion-contract/import-batch";
import { z } from "zod";

import type {
  IncomingRecord,
  IngestImportBatchUseCase,
  JudgedRecord,
  RecordVerdict,
  RejectionReason,
} from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import type { RecordPayload } from "#src/modules/ingestion/domain/ingested-record";
import type {
  FieldError,
  ProblemDetails,
} from "#src/shared/presentation/problem-details";
import { toZodFieldErrors } from "#src/shared/presentation/zod-field-errors";
import { ingestionProblemByRejectionReason } from "./ingestion-problems";

// What a controller attaches to a record before the use case judges it.
type ParsedRecord = IncomingRecord & {
  readonly receivedKey: string | null;
  readonly fieldErrors: ReadonlyArray<FieldError>;
};

type KeyedRecord = { readonly idempotencyKey: string } & RecordPayload;

type BookingStatusChange = Extract<
  IncomingRecord,
  { status: "valid" }
>["bookingStatusChange"];

// Read from an invalid record too, so the caller can tell which of its records was rejected.
const keyedRecordSchema = z.object({ idempotencyKey: idempotencyKeySchema });

const createRecordParser =
  <TRecord extends KeyedRecord>({
    schema,
    bookingStatusChangeOf,
  }: {
    readonly schema: z.ZodType<TRecord>;
    readonly bookingStatusChangeOf:
      | ((record: TRecord) => BookingStatusChange)
      | undefined;
  }) =>
  (record: unknown, index: number): ParsedRecord => {
    const result = schema.safeParse(record, { reportInput: true });

    if (result.success) {
      const { idempotencyKey, ...payload } = result.data;
      const bookingStatusChange = bookingStatusChangeOf?.(result.data);

      return {
        status: "valid",
        idempotencyKey,
        payload,
        ...(bookingStatusChange === undefined ? {} : { bookingStatusChange }),
        receivedKey: idempotencyKey,
        fieldErrors: [],
      };
    }

    const keyed = keyedRecordSchema.safeParse(record);

    return {
      status: "invalid",
      receivedKey: keyed.success ? keyed.data.idempotencyKey : null,
      fieldErrors: toZodFieldErrors({
        error: result.error,
        location: "body",
        parentPath: ["records", index],
      }),
    };
  };

const rejectionDetailByReason = {
  INVALID_RECORD: "One or more fields of the record are invalid.",
  LATE_BOOKING_STATUS:
    "A booking status can change for 7 days after the booked date; this one was not stored.",
  IDEMPOTENCY_KEY_CONFLICT:
    "A record with this idempotency key is already stored with another payload; it was kept as it is.",
} as const satisfies Record<RejectionReason, string>;

const toProblem = ({
  reason,
  fieldErrors,
}: {
  readonly reason: RejectionReason;
  readonly fieldErrors: ReadonlyArray<FieldError>;
}): ProblemDetails => ({
  ...ingestionProblemByRejectionReason[reason],
  detail: rejectionDetailByReason[reason],
  ...(fieldErrors.length === 0 ? {} : { errors: fieldErrors }),
});

const toRecordResponse = (
  { record, verdict }: JudgedRecord<ParsedRecord>,
  index: number,
): ImportBatchResponse["records"][number] =>
  verdict.outcome === "rejected"
    ? {
        index,
        idempotencyKey: record.receivedKey,
        outcome: verdict.outcome,
        problem: toProblem({
          reason: verdict.reason,
          fieldErrors: record.fieldErrors,
        }),
      }
    : { index, idempotencyKey: record.receivedKey, outcome: verdict.outcome };

// How one source's route ingests an import: each record is parsed against the source's contract,
// judged by the use case, and answered with its verdict. The bookings route also says which records
// are status changes, judged against their booked date. One batch, one status code: the route
// answers 201 once the import batch is stored, whatever its records' verdicts.
export const createImportIngestion = <TRecord extends KeyedRecord>({
  source,
  schema,
  bookingStatusChangeOf,
}: {
  readonly source: IngestionSource;
  readonly schema: z.ZodType<TRecord>;
  readonly bookingStatusChangeOf?: (record: TRecord) => BookingStatusChange;
}) => {
  const parseRecord = createRecordParser({ schema, bookingStatusChangeOf });

  return async ({
    ingestImportBatchUseCase,
    records,
  }: {
    readonly ingestImportBatchUseCase: IngestImportBatchUseCase;
    readonly records: ReadonlyArray<unknown>;
  }): Promise<ImportBatchResponse> => {
    const { importBatch, records: judgedRecords } =
      await ingestImportBatchUseCase.execute({
        source,
        records: records.map(parseRecord),
      });
    const countOf = (outcome: RecordVerdict["outcome"]): number =>
      judgedRecords.filter(({ verdict }) => verdict.outcome === outcome).length;

    return {
      importBatch: {
        id: importBatch.id,
        source: importBatch.source,
        receivedAt: importBatch.receivedAt.toString({
          smallestUnit: "millisecond",
        }),
        recordCount: importBatch.recordCount,
        storedCount: countOf("stored"),
        duplicateCount: countOf("duplicate"),
        rejectedCount: countOf("rejected"),
      },
      records: judgedRecords.map(toRecordResponse),
    };
  };
};
