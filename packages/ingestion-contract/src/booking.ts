import { z } from "zod";

import { idempotencyKeySchema } from "./import-batch";

// Relative to the API base URL, which ends with its global prefix (`…/api`).
export const bookingsPath = "ingestion/bookings";

export const bookingStatuses = ["cancelled", "no-show"] as const;

export type BookingStatus = (typeof bookingStatuses)[number];

const bookingFields = {
  idempotencyKey: idempotencyKeySchema,
  bookingId: z.string().min(1).max(64),
  backOfficeRestaurantId: z.string().min(1).max(64),
  bookedFor: z.iso.date(),
};

// A booking carries no diner and no payment: the platform does not see payments, and the
// cockpit never needs to know who booked. A strict object rejects any such field.
export const bookingMadeRecordSchema = z.strictObject({
  ...bookingFields,
  type: z.literal("booking-made"),
  partySize: z.number().int().min(1).max(20),
  madeAt: z.iso.datetime({ offset: true }),
});

// A status reported after the booking is a new record, never an update of the booking. It
// repeats the booked date so ingestion judges it on its own (ADR 0003).
export const bookingStatusChangedRecordSchema = z.strictObject({
  ...bookingFields,
  type: z.literal("booking-status-changed"),
  status: z.enum(bookingStatuses),
  reportedAt: z.iso.datetime({ offset: true }),
});

export const bookingRecordSchema = z.discriminatedUnion("type", [
  bookingMadeRecordSchema,
  bookingStatusChangedRecordSchema,
]);

export type BookingMadeRecord = z.infer<typeof bookingMadeRecordSchema>;

export type BookingStatusChangedRecord = z.infer<
  typeof bookingStatusChangedRecordSchema
>;

export type BookingRecord = z.infer<typeof bookingRecordSchema>;
