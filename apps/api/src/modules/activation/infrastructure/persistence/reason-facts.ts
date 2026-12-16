import { z } from "zod";

import type { ReasonFacts } from "#src/modules/activation/domain/restaurant";

const count = z.number().int().nonnegative();

// The facts column of the activation_score_reasons mart, one shape per reason code. The cockpit
// schema stores them as jsonb: they are parsed here, once, and typed from here on.
const factsParsers = {
  booking_pace_below_trajectory: z
    .object({
      seated_booking_count: count,
      expected_seated_booking_count: z.number().nonnegative(),
      days_since_live: count,
      days_left_in_window: count,
      seated_bookings_needed: count,
      activation_seated_booking_threshold: count,
      activation_window_days: count,
    })
    .transform(
      (facts): ReasonFacts => ({
        kind: "booking_pace_below_trajectory",
        seatedBookingCount: facts.seated_booking_count,
        expectedSeatedBookingCount: facts.expected_seated_booking_count,
        // The explanation counts the days of the window, not the days since going live.
        daysIntoWindow: Math.min(
          facts.days_since_live,
          facts.activation_window_days,
        ),
        daysLeftInWindow: facts.days_left_in_window,
        seatedBookingsNeeded: facts.seated_bookings_needed,
        activationSeatedBookingThreshold:
          facts.activation_seated_booking_threshold,
        activationWindowDays: facts.activation_window_days,
      }),
    ),
  provisional_activation_lost: z
    .object({
      seated_booking_count: count,
      late_no_show_count: count,
      activation_seated_booking_threshold: count,
    })
    .transform(
      (facts): ReasonFacts => ({
        kind: "provisional_activation_lost",
        seatedBookingCount: facts.seated_booking_count,
        lateNoShowCount: facts.late_no_show_count,
        activationSeatedBookingThreshold:
          facts.activation_seated_booking_threshold,
      }),
    ),
  no_weekend_slots_open: z.object({ weekend_slot_count: count }).transform(
    (facts): ReasonFacts => ({
      kind: "no_weekend_slots_open",
      weekendSlotCount: facts.weekend_slot_count,
    }),
  ),
  no_menu: z.object({ dish_count: count }).transform(
    (facts): ReasonFacts => ({
      kind: "no_menu",
      dishCount: facts.dish_count,
    }),
  ),
  no_photos: z.object({ photo_count: count }).transform(
    (facts): ReasonFacts => ({
      kind: "no_photos",
      photoCount: facts.photo_count,
    }),
  ),
} as const satisfies Record<
  // "no follow-up yet" is the API's: no mart row carries it.
  Exclude<ReasonFacts["kind"], "other" | "no_follow_up_yet">,
  z.ZodType<ReasonFacts>
>;

const isKnownReason = (code: string): code is keyof typeof factsParsers =>
  Object.hasOwn(factsParsers, code);

// A new reason starts with a row in the reason catalog (ADR 0004): until the API knows its facts,
// it is "other" and shows dbt's text. A known reason with malformed facts is a bug and fails.
export const parseReasonFacts = (code: string, facts: unknown): ReasonFacts =>
  isKnownReason(code) ? factsParsers[code].parse(facts) : { kind: "other" };
