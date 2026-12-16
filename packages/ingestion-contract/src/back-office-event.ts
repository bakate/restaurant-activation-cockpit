import { z } from "zod";

import { idempotencyKeySchema } from "./import-batch";

// Relative to the API base URL, which ends with its global prefix (`…/api`).
export const backOfficeEventsPath = "ingestion/back-office-events";

export const backOfficeEventTypes = [
  "photos-uploaded",
  "menu-published",
  "slots-opened",
  "bank-details-added",
  "went-live",
] as const;

export type BackOfficeEventType = (typeof backOfficeEventTypes)[number];

const backOfficeEventFields = {
  idempotencyKey: idempotencyKeySchema,
  eventId: z.string().min(1).max(64),
  backOfficeRestaurantId: z.string().min(1).max(64),
  occurredAt: z.iso.datetime({ offset: true }),
};

// What the onboarding team or the restaurant changes in the back-office. Each event is a fact
// at one instant: a later change is a new event, never an update of an earlier one.
export const backOfficeEventRecordSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...backOfficeEventFields,
    type: z.literal("photos-uploaded"),
    photoCount: z.number().int().min(1).max(100),
  }),
  z.strictObject({
    ...backOfficeEventFields,
    type: z.literal("menu-published"),
    dishCount: z.number().int().min(1).max(500),
  }),
  z.strictObject({
    ...backOfficeEventFields,
    type: z.literal("slots-opened"),
    weekdaySlotCount: z.number().int().min(0).max(1000),
    weekendSlotCount: z.number().int().min(0).max(1000),
  }),
  // That the restaurant gave its bank details, never the details themselves: the platform sees no
  // payment data (ADR 0001). A restaurant cannot go live without them.
  z.strictObject({
    ...backOfficeEventFields,
    type: z.literal("bank-details-added"),
  }),
  z.strictObject({
    ...backOfficeEventFields,
    type: z.literal("went-live"),
  }),
]);

export type BackOfficeEventRecord = z.infer<typeof backOfficeEventRecordSchema>;
