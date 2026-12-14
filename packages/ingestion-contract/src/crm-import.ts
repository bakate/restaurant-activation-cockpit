import { z } from "zod";

import { idempotencyKeySchema } from "./import-batch";

// Relative to the API base URL, which ends with its global prefix (`…/api`).
export const crmImportsPath = "ingestion/crm-imports";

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
