import { z } from "zod";

// Relative to the API base URL, which ends with its global prefix (`…/api`).
export const crmImportsPath = "ingestion/crm-imports";

// A source with more records sends several imports: idempotency keys make a resend of all of
// them safe, so a failed import needs no bookkeeping.
export const maximumRecordsPerImport = 200;

// The API refuses a larger body before reading it. The bound holds for any valid import: a record
// at its maximum sizes, every character escaped as \u0001 in JSON, weighs about 3.3 kB, and 200 of
// them about 660 kB.
export const maximumImportBodyBytes = 1024 * 1024;

export const idempotencyKeySchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9._:-]+$/);

// One signed restaurant, as the CRM exports it. The back-office ID can be missing in the CRM:
// ingestion stores the record as it is, and dbt quarantines what does not match (ADR 0003).
export const crmSignatureRecordSchema = z.strictObject({
  idempotencyKey: idempotencyKeySchema,
  crmAccountId: z.string().min(1).max(64),
  backOfficeRestaurantId: z.string().min(1).max(64).nullable(),
  restaurantName: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  postalCode: z.string().regex(/^\d{5}$/),
  country: z.literal("FR"),
  signedOn: z.iso.date(),
  accountManagerId: z.string().min(1).max(64),
});

export type CrmSignatureRecord = z.infer<typeof crmSignatureRecordSchema>;

// The envelope is validated as a whole; each record is validated on its own, so one invalid
// record never rejects the batch.
export const crmImportRequestSchema = z.strictObject({
  records: z.array(z.unknown()).min(1).max(maximumRecordsPerImport),
});

export const recordOutcomes = ["stored", "duplicate", "rejected"] as const;

export type RecordOutcome = (typeof recordOutcomes)[number];

const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  errors: z
    .array(
      z
        .object({
          in: z.string(),
          pointer: z.string(),
          code: z.string(),
          params: z.record(z.string(), z.union([z.string(), z.number()])),
        })
        .partial({ params: true }),
    )
    .readonly()
    .optional(),
});

export const importBatchResponseSchema = z.object({
  importBatch: z.object({
    id: z.uuid(),
    source: z.literal("crm"),
    receivedAt: z.iso.datetime(),
    recordCount: z.number().int(),
    storedCount: z.number().int(),
    duplicateCount: z.number().int(),
    rejectedCount: z.number().int(),
  }),
  records: z
    .array(
      z.object({
        index: z.number().int(),
        idempotencyKey: z.string().nullable(),
        outcome: z.enum(recordOutcomes),
        problem: problemSchema.optional(),
      }),
    )
    .readonly(),
});

export type ImportBatchResponse = z.infer<typeof importBatchResponseSchema>;
