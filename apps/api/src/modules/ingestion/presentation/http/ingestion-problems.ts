import { HttpStatus } from "@nestjs/common";

import type { RejectionReason } from "#src/modules/ingestion/application/use-cases/ingest-import-batch.use-case";
import type { ProblemKind } from "#src/shared/presentation/problem-details";

type IngestionProblem = ProblemKind & { readonly status: HttpStatus };

// RFC 9457: clients match on `type`, so a published type never changes.
export const ingestionProblems = {
  invalidRecord: {
    type: "ingestion/invalid-record",
    title: "The record does not follow the import contract.",
    status: HttpStatus.UNPROCESSABLE_ENTITY,
  },
  lateBookingStatus: {
    type: "ingestion/late-booking-status",
    title:
      "The booking status was reported more than 7 days after the booked date.",
    status: HttpStatus.UNPROCESSABLE_ENTITY,
  },
  idempotencyKeyConflict: {
    type: "ingestion/idempotency-key-conflict",
    title: "The idempotency key was already used with another payload.",
    status: HttpStatus.CONFLICT,
  },
} as const satisfies Record<string, IngestionProblem>;

export const ingestionProblemByRejectionReason = {
  INVALID_RECORD: ingestionProblems.invalidRecord,
  LATE_BOOKING_STATUS: ingestionProblems.lateBookingStatus,
  IDEMPOTENCY_KEY_CONFLICT: ingestionProblems.idempotencyKeyConflict,
} as const satisfies Record<RejectionReason, IngestionProblem>;
