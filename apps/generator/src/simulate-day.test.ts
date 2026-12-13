import { backOfficeEventRecordSchema } from "@workspace/ingestion-contract/back-office-event";
import {
  type BookingRecord,
  bookingRecordSchema,
} from "@workspace/ingestion-contract/booking";
import { crmSignatureRecordSchema } from "@workspace/ingestion-contract/crm-import";
import { describe, expect, it } from "vitest";

import { simulateDay } from "./simulate-day";

const daysOfMarch2027 = Array.from(
  { length: 31 },
  (_, index) => `2027-03-${String(index + 1).padStart(2, "0")}`,
);

const signedRestaurantsOf = ({ seed }: { readonly seed: number }) =>
  daysOfMarch2027.flatMap(
    (day) => simulateDay({ seed, day }).crmImport.records,
  );

describe("simulate-day: the signed restaurants of one day, from a seed", () => {
  it("Given the same seed and day, when the day is simulated twice, then the signed restaurants are identical", () => {
    const first = simulateDay({ seed: 42, day: "2027-03-02" });
    const second = simulateDay({ seed: 42, day: "2027-03-02" });

    expect(second).toEqual(first);
  });

  it("Given another seed, when the same day is simulated, then other restaurants are signed", () => {
    const first = simulateDay({ seed: 42, day: "2027-03-02" });
    const second = simulateDay({ seed: 43, day: "2027-03-02" });

    expect(second).not.toEqual(first);
  });

  it("Given a month of days, when each is simulated, then about 180 restaurants are signed", () => {
    expect(signedRestaurantsOf({ seed: 42 }).length).toBeGreaterThanOrEqual(
      150,
    );
    expect(signedRestaurantsOf({ seed: 42 }).length).toBeLessThanOrEqual(210);
  });

  it("Given a month of days, when each is simulated, then every record follows the CRM import contract, in France, signed on its day", () => {
    for (const day of daysOfMarch2027) {
      for (const record of simulateDay({ seed: 7, day }).crmImport.records) {
        expect(crmSignatureRecordSchema.parse(record)).toEqual(record);
        expect(record).toMatchObject({ country: "FR", signedOn: day });
      }
    }
  });

  it("Given a month of days, when each is simulated, then no idempotency key is used twice", () => {
    const keys = signedRestaurantsOf({ seed: 42 }).map(
      ({ idempotencyKey }) => idempotencyKey,
    );

    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("simulate-day: the back-office events and bookings sent on one day", () => {
  // Simulated once: each day recomputes the lifecycles of the restaurants signed before it.
  const sentDays = daysOfMarch2027.map((day) => ({
    day,
    ...simulateDay({ seed: 42, day }),
  }));

  const dayOf = (instant: string): string =>
    Temporal.Instant.from(instant)
      .toZonedDateTimeISO("Europe/Paris")
      .toPlainDate()
      .toString();

  // The day a record happened on: it is late when it is sent on a later day.
  const occurredOn = (
    record: BookingRecord | { readonly occurredAt: string },
  ): string => {
    if ("occurredAt" in record) {
      return dayOf(record.occurredAt);
    }

    return dayOf(
      record.type === "booking-made" ? record.madeAt : record.reportedAt,
    );
  };

  const sentRecords = sentDays.flatMap(({ day, backOfficeEvents, bookings }) =>
    [...backOfficeEvents.records, ...bookings.records].map((record) => ({
      day,
      record,
    })),
  );

  it("Given a month of days, when each is simulated, then every record follows its contract, so none carries a diner or a payment", () => {
    for (const { backOfficeEvents, bookings } of sentDays) {
      for (const record of backOfficeEvents.records) {
        expect(backOfficeEventRecordSchema.parse(record)).toEqual(record);
      }
      for (const record of bookings.records) {
        expect(bookingRecordSchema.parse(record)).toEqual(record);
      }
    }
  });

  it("Given a month of days, when each is simulated, then restaurants go live and receive bookings, cancellations and no-shows", () => {
    const types = new Set(sentRecords.map(({ record }) => record.type));
    const statuses = new Set(
      sentRecords.flatMap(({ record }) =>
        record.type === "booking-status-changed" ? [record.status] : [],
      ),
    );

    expect(types).toEqual(
      new Set([
        "photos-uploaded",
        "menu-published",
        "slots-opened",
        "went-live",
        "booking-made",
        "booking-status-changed",
      ]),
    );
    expect(statuses).toEqual(new Set(["cancelled", "no-show"]));
  });

  it("Given a month of days, when each is simulated, then about 2% of the records are sent twice or a day late", () => {
    const sentCountByDayAndKey = new Map<string, number>();
    for (const { day, record } of sentRecords) {
      const dayAndKey = `${day}|${record.idempotencyKey}`;
      sentCountByDayAndKey.set(
        dayAndKey,
        (sentCountByDayAndKey.get(dayAndKey) ?? 0) + 1,
      );
    }
    const duplicates = [...sentCountByDayAndKey.values()].filter(
      (count) => count > 1,
    ).length;
    const late = sentRecords.filter(
      ({ day, record }) => occurredOn(record) !== day,
    ).length;
    const anomalyRate = (duplicates + late) / sentRecords.length;

    expect(duplicates).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(0);
    expect(anomalyRate).toBeGreaterThanOrEqual(0.01);
    expect(anomalyRate).toBeLessThanOrEqual(0.03);
  });

  it("Given a month of days, when each is simulated, then a no-show is a new record sent days after its booking, never more than 7 days after the booked date", () => {
    const bookingDayById = new Map(
      sentRecords.flatMap(({ day, record }) =>
        record.type === "booking-made" ? [[record.bookingId, day]] : [],
      ),
    );
    const noShows = sentRecords.flatMap(({ day, record }) =>
      record.type === "booking-status-changed" && record.status === "no-show"
        ? [{ day, record }]
        : [],
    );
    const reportedAfterTheBookedDate = noShows.filter(
      ({ day, record }) => day > record.bookedFor,
    );

    expect(reportedAfterTheBookedDate.length).toBeGreaterThan(0);
    for (const { day, record } of noShows) {
      const bookingDay = bookingDayById.get(record.bookingId);
      if (bookingDay !== undefined) {
        expect(bookingDay <= day).toBe(true);
      }
      expect(
        Temporal.PlainDate.from(record.bookedFor).until(day).days,
      ).toBeLessThanOrEqual(7);
    }
  });
});
