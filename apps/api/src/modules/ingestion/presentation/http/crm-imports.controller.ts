import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from "@nestjs/common";
import {
  crmImportRequestSchema,
  crmImportsPath,
  crmSignatureRecordSchema,
  type ImportBatchResponse,
  idempotencyKeySchema,
} from "@workspace/ingestion-contract/crm-import";
import { z } from "zod";

import {
  type IncomingRecord,
  IngestImportBatchUseCase,
  type JudgedRecord,
  type RecordVerdict,
} from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import type {
  FieldError,
  ProblemDetails,
} from "#src/shared/presentation/problem-details";
import { toZodFieldErrors } from "#src/shared/presentation/zod-field-errors";
import { ZodValidationPipe } from "#src/shared/presentation/zod-validation.pipe";
import { ingestionProblemByRejectionReason } from "./ingestion-problems";

type RejectionReason = Extract<
  RecordVerdict,
  { outcome: "rejected" }
>["reason"];

// What the controller attaches to a record before the use case judges it.
type ParsedRecord = IncomingRecord & {
  readonly receivedKey: string | null;
  readonly fieldErrors: ReadonlyArray<FieldError>;
};

// Read from an invalid record too, so the caller can tell which of its records was rejected.
const keyedRecordSchema = z.object({ idempotencyKey: idempotencyKeySchema });

const parseRecord = (record: unknown, index: number): ParsedRecord => {
  const result = crmSignatureRecordSchema.safeParse(record, {
    reportInput: true,
  });

  if (result.success) {
    const { idempotencyKey, ...payload } = result.data;

    return {
      status: "valid",
      idempotencyKey,
      payload,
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

// One batch, one status code: 201 once the import batch is stored, whatever its records' verdicts.
// A request whose envelope is invalid is a 400 and stores nothing.
@Controller(crmImportsPath)
export class CrmImportsController {
  constructor(
    @Inject(IngestImportBatchUseCase)
    private readonly ingestImportBatchUseCase: IngestImportBatchUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async importCrm(
    @Body(new ZodValidationPipe(crmImportRequestSchema))
    request: z.infer<typeof crmImportRequestSchema>,
  ): Promise<ImportBatchResponse> {
    const { importBatch, records } =
      await this.ingestImportBatchUseCase.execute({
        source: "crm",
        records: request.records.map(parseRecord),
      });
    const countOf = (outcome: RecordVerdict["outcome"]): number =>
      records.filter(({ verdict }) => verdict.outcome === outcome).length;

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
      records: records.map(toRecordResponse),
    };
  }
}
