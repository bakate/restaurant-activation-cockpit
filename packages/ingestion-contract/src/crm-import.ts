import { z } from "zod";

import { idempotencyKeySchema } from "./import-batch";

// Relative to the API base URL, which ends with its global prefix (`…/api`).
export const crmImportsPath = "ingestion/crm-imports";

const crmRecordFields = {
  idempotencyKey: idempotencyKeySchema,
  crmAccountId: z.string().min(1).max(64),
};

// One signed restaurant, as the CRM exports it. The back-office ID can be missing in the CRM:
// ingestion stores the record as it is, and dbt quarantines what does not match (ADR 0003).
export const crmSignatureRecordSchema = z.strictObject({
  ...crmRecordFields,
  type: z.literal("contract-signed"),
  backOfficeRestaurantId: z.string().min(1).max(64).nullable(),
  restaurantName: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  postalCode: z.string().regex(/^\d{5}$/),
  country: z.literal("FR"),
  signedOn: z.iso.date(),
  accountManagerId: z.string().min(1).max(64),
});

// A contract cancelled in the CRM, from the day it takes effect. It names the CRM account only:
// dbt finds the restaurant through that account's signature, whichever arrived first (ADR 0003).
export const crmCancellationRecordSchema = z.strictObject({
  ...crmRecordFields,
  type: z.literal("contract-cancelled"),
  cancelledOn: z.iso.date(),
});

export const crmRecordSchema = z.discriminatedUnion("type", [
  crmSignatureRecordSchema,
  crmCancellationRecordSchema,
]);

export type CrmSignatureRecord = z.infer<typeof crmSignatureRecordSchema>;

export type CrmCancellationRecord = z.infer<typeof crmCancellationRecordSchema>;

export type CrmRecord = z.infer<typeof crmRecordSchema>;
