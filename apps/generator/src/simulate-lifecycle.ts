import type { BackOfficeEventRecord } from "@workspace/ingestion-contract/back-office-event";
import type {
  BookingRecord,
  BookingStatus,
} from "@workspace/ingestion-contract/booking";
import type { CrmSignatureRecord } from "@workspace/ingestion-contract/crm-import";
import { platformTimeZone } from "@workspace/ingestion-contract/import-batch";

import { createSeededRandom, type SeededRandom } from "./seeded-random";
import { simulateSignatures } from "./simulate-signatures";

// A day as a count of days since 1970-01-01: a lifecycle does its date arithmetic on integers.
type DayNumber = number;

const millisecondsPerDay = 86_400_000;

const toDayNumber = (day: string): DayNumber =>
  Date.parse(`${day}T00:00:00Z`) / millisecondsPerDay;

const toDay = (dayNumber: DayNumber): string =>
  new Date(dayNumber * millisecondsPerDay).toISOString().slice(0, 10);

// One record the lifecycle produces, and the day the generator sends it on. Every random draw is
// made when the lifecycle is computed; `record` only formats, so a day formats only its own.
type Delivery =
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

// The oldest signature whose records can still be sent today: going live, then the bookings,
// their no-shows and a late delivery.
const lifecycleSpanDays =
  liveDelayDays.maximum +
  bookingDaysAfterLive +
  maximumBookingLeadDays +
  Math.max(...noShowReportDelayDays) +
  1;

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

// Every record of one signed restaurant, from its signature to its last booking. A pure function
// of the seed and the signature: each day of the simulation recomputes it and keeps its own
// deliveries, so a record sent late is sent on exactly one later day.
const simulateLifecycle = ({
  seed,
  signature,
}: {
  readonly seed: number;
  readonly signature: CrmSignatureRecord;
}): ReadonlyArray<Delivery> => {
  const random = createSeededRandom(
    `${seed}:lifecycle:${signature.crmAccountId}`,
  );
  const deliveries: Array<Delivery> = [];

  // The back-office always knows its own ID, even when the CRM record lacks it.
  const fallbackRestaurantId = `BO-${random.identifier(8)}`;
  const backOfficeRestaurantId =
    signature.backOfficeRestaurantId ?? fallbackRestaurantId;

  const deliver = (
    delivery:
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

  const signedOn = toDayNumber(signature.signedOn);
  const blocked = random.next() < blockedRate;
  const liveDelay = random.integerBetween(
    liveDelayDays.minimum,
    liveDelayDays.maximum,
  );
  const liveOn = signedOn + liveDelay;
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

  if (blocked) {
    return deliveries;
  }

  backOfficeEvent(liveOn, { type: "went-live" });

  const dailyBookingChance = random.pick(dailyBookingChances);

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
        statusChange("no-show", bookedFor + random.pick(noShowReportDelayDays));
      }
    }
  }

  return deliveries;
};

// The back-office events and bookings sent on one day. They come from restaurants signed on
// earlier days: every signature old enough to still send a record today is recomputed from the
// seed, and its lifecycle keeps only the records sent on this day.
export const simulateRecordsSentOn = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): {
  readonly backOfficeEvents: ReadonlyArray<BackOfficeEventRecord>;
  readonly bookings: ReadonlyArray<BookingRecord>;
} => {
  const sentOn = toDayNumber(day);
  const deliveries = Array.from(
    { length: lifecycleSpanDays + 1 },
    (_, daysAgo) => toDay(sentOn - daysAgo),
  )
    .flatMap((signedOn) => simulateSignatures({ seed, day: signedOn }))
    .flatMap((signature) => simulateLifecycle({ seed, signature }))
    .filter((delivery) => delivery.sentOn === sentOn);

  return {
    backOfficeEvents: deliveries.flatMap((delivery) =>
      delivery.source === "back-office" ? [delivery.record()] : [],
    ),
    bookings: deliveries.flatMap((delivery) =>
      delivery.source === "bookings" ? [delivery.record()] : [],
    ),
  };
};
