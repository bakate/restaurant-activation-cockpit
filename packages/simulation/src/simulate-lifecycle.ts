import type { BackOfficeEventRecord } from "@workspace/ingestion-contract/back-office-event";
import type {
  BookingRecord,
  BookingStatus,
} from "@workspace/ingestion-contract/booking";
import type { CrmCancellationRecord } from "@workspace/ingestion-contract/crm-import";
import { platformTimeZone } from "@workspace/ingestion-contract/import-batch";

import { createSeededRandom, type SeededRandom } from "./seeded-random";
import type { SimulatedSignature } from "./simulate-signatures";

// A day as a count of days since 1970-01-01: a lifecycle does its date arithmetic on integers.
export type DayNumber = number;

const millisecondsPerDay = 86_400_000;

export const toDayNumber = (day: string): DayNumber =>
  Date.parse(`${day}T00:00:00Z`) / millisecondsPerDay;

export const toDay = (dayNumber: DayNumber): string =>
  new Date(dayNumber * millisecondsPerDay).toISOString().slice(0, 10);

// One record the lifecycle produces, and the day the generator sends it on. Every random draw is
// made when the lifecycle is computed; `record` only formats, so a day formats only its own.
export type Delivery =
  | {
      readonly source: "crm";
      readonly sentOn: DayNumber;
      readonly record: () => CrmCancellationRecord;
    }
  | {
      readonly source: "back-office";
      readonly sentOn: DayNumber;
      readonly record: () => BackOfficeEventRecord;
    }
  | {
      readonly source: "bookings";
      readonly sentOn: DayNumber;
      readonly record: () => BookingRecord;
    };

// About 15% of signed restaurants stay blocked and never go live (ADR 0001).
const blockedRate = 0.15;
const liveDelayDays = { minimum: 4, maximum: 13 } as const;

// The share of restaurants that do each step before going live: the missing ones are reasons of
// the activation score.
const photosRate = 0.8;
const menuRate = 0.75;
const slotsRate = 0.9;
const noWeekendSlotsRate = 0.3;
// A restaurant cannot go live without its bank details: every live restaurant gave them, and most
// blocked ones did not, the onboarding team's usual blocker.
const blockedBankDetailsRate = 0.3;

// Bookings are simulated over the activation window and until day 37, and a bit beyond.
const bookingDaysAfterLive = 45;
// The chance of a booking on a given day: some restaurants activate, others do not.
const dailyBookingChances = [0.1, 0.25, 0.45, 0.8] as const;
const maximumBookingLeadDays = 6;

const cancellationRate = 0.1;
const noShowRate = 0.08;
// A restaurant reports a no-show the same day, or days later: never more than 6 days after the
// booked date, so even a late delivery stays inside the 7-day window.
const noShowReportDelayDays = [0, 1, 1, 2, 2, 3, 4, 5, 6] as const;

// About 2% of the records do not arrive as they should, and ingestion absorbs them: 1% arrive the
// next day, 1% are sent twice.
const lateDeliveryRate = 0.01;
const duplicateDeliveryRate = 0.01;

// "Activated" as ADR 0001 defines it, with the generator's own constants and never dbt's settings:
// the history must not change when the thresholds are tuned, or their validation would be circular.
const activationWindowDays = 30;
const activationSeatedBookingCount = 10;

type Outcome = "blocked" | "activated" | "not-activated";

// The share of restaurants that cancel within 6 months, by outcome: the gap between activated and
// not-activated restaurants is what validating ADR 0001's threshold must find in the history.
const churnRateByOutcome = {
  activated: 0.1,
  "not-activated": 0.35,
  blocked: 0.5,
} as const satisfies Record<Outcome, number>;

// Most cancel when the commitment ends; the others at the end of month 4 or 5.
const commitmentMonths = 3;
const commitmentEndCancellationRate = 0.7;
const laterCancellationMonths = [4, 5] as const;

// The oldest signature whose records can still be sent today: its last booking's no-show or its
// latest cancellation, delivered a day late. Derived from the constants above, so changing one of
// them never drops a record from a day; a month is counted as 31 days, an upper bound.
const longestMonthDays = 31;
export const lifecycleSpanDays =
  Math.max(
    liveDelayDays.maximum +
      bookingDaysAfterLive +
      maximumBookingLeadDays +
      Math.max(...noShowReportDelayDays),
    Math.max(commitmentMonths, ...laterCancellationMonths) * longestMonthDays,
  ) + 1;

// An instant on a day in Paris, with its offset, as the sources send it. The time is drawn now;
// the instant is formatted when the record is.
const instantOn = ({
  random,
  day,
  openingHour = 8,
  closingHour = 22,
}: {
  readonly random: SeededRandom;
  readonly day: DayNumber;
  readonly openingHour?: number;
  readonly closingHour?: number;
}): (() => string) => {
  const hour = random.integerBetween(openingHour, closingHour - 1);
  const minute = random.integerBetween(0, 59);

  return () =>
    Temporal.PlainDate.from(toDay(day))
      .toPlainDateTime({ hour, minute })
      .toZonedDateTime(platformTimeZone)
      .toString({ timeZoneName: "never" });
};

// Every record of one signed restaurant after its signature: its back-office events, its bookings
// and, if it churns, its contract cancellation. A pure function of the seed and the signature, so
// computing it again gives the same records, and a record sent late is sent on exactly one day.
// New draws go after the existing ones: an earlier draw never moves, nor the records it makes.
export const simulateLifecycle = ({
  seed,
  signature: { record: signature, identityAnomaly },
}: {
  readonly seed: number;
  readonly signature: SimulatedSignature;
}): ReadonlyArray<Delivery> => {
  // A re-signature or a CRM duplicate has no lifecycle of its own: its restaurant already has one
  // under its first CRM account.
  if (
    identityAnomaly === "re-signature" ||
    identityAnomaly === "crm-duplicate"
  ) {
    return [];
  }

  const random = createSeededRandom(
    `${seed}:lifecycle:${signature.crmAccountId}`,
  );
  const deliveries: Array<Delivery> = [];

  // The back-office always knows its own ID, even when the CRM record lacks it or names another.
  const fallbackRestaurantId = `BO-${random.identifier(8)}`;
  const backOfficeRestaurantId =
    identityAnomaly === "unknown-back-office-id"
      ? fallbackRestaurantId
      : (signature.backOfficeRestaurantId ?? fallbackRestaurantId);

  const deliver = (
    delivery:
      | {
          readonly source: "crm";
          readonly record: () => CrmCancellationRecord;
        }
      | {
          readonly source: "back-office";
          readonly record: () => BackOfficeEventRecord;
        }
      | {
          readonly source: "bookings";
          readonly record: () => BookingRecord;
        },
    occurredOn: DayNumber,
  ): void => {
    const draw = random.next();

    if (draw < lateDeliveryRate) {
      deliveries.push({ ...delivery, sentOn: occurredOn + 1 });
      return;
    }

    deliveries.push({ ...delivery, sentOn: occurredOn });

    if (draw < lateDeliveryRate + duplicateDeliveryRate) {
      deliveries.push({ ...delivery, sentOn: occurredOn });
    }
  };

  const backOfficeEvent = (
    occurredOn: DayNumber,
    details:
      | { readonly type: "photos-uploaded"; readonly photoCount: number }
      | { readonly type: "menu-published"; readonly dishCount: number }
      | {
          readonly type: "slots-opened";
          readonly weekdaySlotCount: number;
          readonly weekendSlotCount: number;
        }
      | { readonly type: "bank-details-added" }
      | { readonly type: "went-live" },
  ): void => {
    const eventId = `EV-${random.identifier(10)}`;
    const occurredAt = instantOn({ random, day: occurredOn });

    deliver(
      {
        source: "back-office",
        record: () => ({
          idempotencyKey: `back-office-event:${eventId}`,
          eventId,
          backOfficeRestaurantId,
          occurredAt: occurredAt(),
          ...details,
        }),
      },
      occurredOn,
    );
  };

  // Goes live, receives bookings and tells whether it activated.
  const goLive = (liveOn: DayNumber): Outcome => {
    backOfficeEvent(liveOn, { type: "went-live" });

    const dailyBookingChance = random.pick(dailyBookingChances);
    let seatedBookingsInWindow = 0;

    for (let offset = 0; offset < bookingDaysAfterLive; offset += 1) {
      const bookedFor = liveOn + offset;
      const bookingCount =
        random.next() < dailyBookingChance ? random.integerBetween(1, 2) : 0;

      for (let booking = 0; booking < bookingCount; booking += 1) {
        const bookingId = `BK-${random.identifier(10)}`;
        const lead = Math.min(
          random.integerBetween(0, maximumBookingLeadDays),
          offset,
        );
        const madeOn = bookedFor - lead;
        const partySize = random.integerBetween(1, 8);
        const madeAt = instantOn({ random, day: madeOn, closingHour: 18 });

        deliver(
          {
            source: "bookings",
            record: () => ({
              idempotencyKey: `booking:${bookingId}`,
              type: "booking-made",
              bookingId,
              backOfficeRestaurantId,
              bookedFor: toDay(bookedFor),
              partySize,
              madeAt: madeAt(),
            }),
          },
          madeOn,
        );

        const statusChange = (
          status: BookingStatus,
          reportedOn: DayNumber,
        ): void => {
          const reportedAt = instantOn({ random, day: reportedOn });

          deliver(
            {
              source: "bookings",
              record: () => ({
                idempotencyKey: `booking-status-change:${bookingId}:${status}`,
                type: "booking-status-changed",
                bookingId,
                backOfficeRestaurantId,
                bookedFor: toDay(bookedFor),
                status,
                reportedAt: reportedAt(),
              }),
            },
            reportedOn,
          );
        };
        const fate = random.next();

        if (fate < cancellationRate) {
          statusChange("cancelled", madeOn + random.integerBetween(0, lead));
        } else if (fate < cancellationRate + noShowRate) {
          statusChange(
            "no-show",
            bookedFor + random.pick(noShowReportDelayDays),
          );
        } else if (offset < activationWindowDays) {
          seatedBookingsInWindow += 1;
        }
      }
    }

    return seatedBookingsInWindow >= activationSeatedBookingCount
      ? "activated"
      : "not-activated";
  };

  // A churned restaurant's contract is cancelled from a month anniversary of its signature.
  const churn = (outcome: Outcome): void => {
    if (random.next() >= churnRateByOutcome[outcome]) {
      return;
    }

    const months =
      random.next() < commitmentEndCancellationRate
        ? commitmentMonths
        : random.pick(laterCancellationMonths);
    const cancelledOn = Temporal.PlainDate.from(signature.signedOn)
      .add({ months })
      .toString();

    deliver(
      {
        source: "crm",
        record: () => ({
          idempotencyKey: `crm-cancellation:${signature.crmAccountId}`,
          type: "contract-cancelled",
          crmAccountId: signature.crmAccountId,
          cancelledOn,
        }),
      },
      toDayNumber(cancelledOn),
    );
  };

  const signedOn = toDayNumber(signature.signedOn);
  const blocked = random.next() < blockedRate;
  const liveDelay = random.integerBetween(
    liveDelayDays.minimum,
    liveDelayDays.maximum,
  );
  const beforeLive = () => signedOn + random.integerBetween(1, liveDelay - 1);

  if (random.next() < photosRate) {
    backOfficeEvent(beforeLive(), {
      type: "photos-uploaded",
      photoCount: random.integerBetween(3, 30),
    });
  }

  if (random.next() < menuRate) {
    backOfficeEvent(beforeLive(), {
      type: "menu-published",
      dishCount: random.integerBetween(8, 60),
    });
  }

  if (random.next() < slotsRate) {
    backOfficeEvent(beforeLive(), {
      type: "slots-opened",
      weekdaySlotCount: random.integerBetween(20, 80),
      weekendSlotCount:
        random.next() < noWeekendSlotsRate ? 0 : random.integerBetween(8, 40),
    });
  }

  churn(blocked ? "blocked" : goLive(signedOn + liveDelay));

  // Drawn after every earlier draw, so the records of the history sent before it never change.
  if (!blocked || random.next() < blockedBankDetailsRate) {
    backOfficeEvent(beforeLive(), { type: "bank-details-added" });
  }

  return deliveries;
};
