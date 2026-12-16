import { backOfficeEventRecordSchema } from "@workspace/ingestion-contract/back-office-event";
import {
  type BookingRecord,
  bookingRecordSchema,
} from "@workspace/ingestion-contract/booking";
import {
  crmRecordSchema,
  crmSignatureRecordSchema,
} from "@workspace/ingestion-contract/crm-import";
import { describe, expect, it } from "vitest";

import { simulateDay, simulateDays } from "./simulate-days";
import { firstSignatureDay, simulateSignatures } from "./simulate-signatures";

const daysOfMarch2027 = Array.from(
  { length: 31 },
  (_, index) => `2027-03-${String(index + 1).padStart(2, "0")}`,
);

const signedRestaurantsOf = ({ seed }: { readonly seed: number }) =>
  simulateDays({ seed, from: "2027-03-01", to: "2027-03-31" }).flatMap(
    ({ records }) =>
      records.crm.flatMap((record) =>
        record.type === "contract-signed" ? [record] : [],
      ),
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

  it("Given a month of days, when each is simulated, then every record follows the CRM import contract, and every signature is in France, signed on its day", () => {
    for (const { day, records } of simulateDays({
      seed: 7,
      from: "2027-03-01",
      to: "2027-03-31",
    })) {
      for (const record of records.crm) {
        expect(crmRecordSchema.parse(record)).toEqual(record);
        if (record.type === "contract-signed") {
          expect(crmSignatureRecordSchema.parse(record)).toEqual(record);
          expect(record).toMatchObject({ country: "FR", signedOn: day });
        }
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

describe("simulate-signatures: the identity anomalies dbt quarantines, over a month", () => {
  const signatures = daysOfMarch2027.flatMap((day) =>
    simulateSignatures({ seed: 42, day }),
  );

  const rateOf = (identityAnomaly: string): number =>
    signatures.filter(
      (signature) => signature.identityAnomaly === identityAnomaly,
    ).length / signatures.length;

  it("Given a month of days, when each is simulated, then about 5% of the signatures have no back-office ID", () => {
    expect(rateOf("missing-back-office-id")).toBeGreaterThanOrEqual(0.03);
    expect(rateOf("missing-back-office-id")).toBeLessThanOrEqual(0.07);
    for (const { record, identityAnomaly } of signatures) {
      expect(record.backOfficeRestaurantId === null).toBe(
        identityAnomaly === "missing-back-office-id",
      );
    }
  });

  it("Given a month of days, when each is simulated, then a few signatures name an unknown back-office ID, are re-signatures or are CRM duplicates", () => {
    for (const identityAnomaly of [
      "unknown-back-office-id",
      "re-signature",
      "crm-duplicate",
    ]) {
      expect(rateOf(identityAnomaly)).toBeGreaterThan(0);
      expect(rateOf(identityAnomaly)).toBeLessThanOrEqual(0.03);
    }
  });

  it("Given a month of days, when each is simulated twice, then the anomalies are identical", () => {
    expect(
      daysOfMarch2027.flatMap((day) => simulateSignatures({ seed: 42, day })),
    ).toEqual(signatures);
  });
});

describe("simulate-day: the back-office events and bookings sent on one day", () => {
  const sentDays = simulateDays({
    seed: 42,
    from: "2027-03-01",
    to: "2027-03-31",
  });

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

  const sentRecords = sentDays.flatMap(({ day, records }) =>
    [...records["back-office"], ...records.bookings].map((record) => ({
      day,
      record,
    })),
  );

  it("Given a month of days, when each is simulated, then every record follows its contract, so none carries a diner or a payment", () => {
    for (const { records } of sentDays) {
      for (const record of records["back-office"]) {
        expect(backOfficeEventRecordSchema.parse(record)).toEqual(record);
      }
      for (const record of records.bookings) {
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
        "bank-details-added",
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

describe("simulate-days: a range of days is the days simulated one by one", () => {
  it("Given a week, when it is simulated as a range, then each day is the day simulated alone", () => {
    const week = daysOfMarch2027.slice(0, 7);

    expect(
      simulateDays({ seed: 42, from: "2027-03-01", to: "2027-03-07" }),
    ).toEqual(week.map((day) => simulateDay({ seed: 42, day })));
  });

  it("Given the same seed, when two months are simulated twice, then the history is identical", () => {
    const range = { seed: 42, from: "2026-01-01", to: "2026-02-28" } as const;

    expect(simulateDays(range)).toEqual(simulateDays(range));
  });
});

// The 12 months the first production backfill sends, read from the records alone, as dbt will.
describe("simulate-days: 12 months of history", () => {
  const history = simulateDays({
    seed: 42,
    from: firstSignatureDay,
    to: "2026-12-14",
  });

  const crmRecords = history.flatMap(({ records }) => records.crm);
  const backOfficeEvents = history.flatMap(
    ({ records }) => records["back-office"],
  );
  const bookings = history.flatMap(({ records }) => records.bookings);

  const signatures = crmRecords.flatMap((record) =>
    record.type === "contract-signed" ? [record] : [],
  );
  const cancelledOnByAccount = new Map(
    crmRecords.flatMap((record) =>
      record.type === "contract-cancelled"
        ? [[record.crmAccountId, record.cancelledOn] as const]
        : [],
    ),
  );

  const liveOnByRestaurant = new Map(
    backOfficeEvents.flatMap((record) =>
      record.type === "went-live"
        ? [
            [
              record.backOfficeRestaurantId,
              Temporal.Instant.from(record.occurredAt)
                .toZonedDateTimeISO("Europe/Paris")
                .toPlainDate(),
            ] as const,
          ]
        : [],
    ),
  );
  const unseatedBookingIds = new Set(
    bookings.flatMap((record) =>
      record.type === "booking-status-changed" ? [record.bookingId] : [],
    ),
  );
  // Sent twice, a booking still counts once.
  const seatedBookingIdsByRestaurant = Map.groupBy(
    new Map(
      bookings.flatMap((record) =>
        record.type === "booking-made" &&
        !unseatedBookingIds.has(record.bookingId)
          ? [[record.bookingId, record] as const]
          : [],
      ),
    ).values(),
    ({ backOfficeRestaurantId }) => backOfficeRestaurantId,
  );

  // ADR 0001: at least 10 seated bookings within the 30 days after going live.
  const outcomeOf = (
    backOfficeRestaurantId: string,
  ): "blocked" | "activated" | "not-activated" => {
    const liveOn = liveOnByRestaurant.get(backOfficeRestaurantId);

    if (liveOn === undefined) {
      return "blocked";
    }

    const seatedInWindow = (
      seatedBookingIdsByRestaurant.get(backOfficeRestaurantId) ?? []
    ).filter(({ bookedFor }) => {
      const daysAfterLive = liveOn.until(bookedFor).days;

      return daysAfterLive >= 0 && daysAfterLive < 30;
    }).length;

    return seatedInWindow >= 10 ? "activated" : "not-activated";
  };

  // The four quarantine reasons of ADR 0003, read from the records alone, as dbt will.
  const sentBackOfficeIds = new Set(
    backOfficeEvents.map(
      ({ backOfficeRestaurantId }) => backOfficeRestaurantId,
    ),
  );
  const signaturesByBackOfficeId = Map.groupBy(
    signatures.flatMap((signature) =>
      signature.backOfficeRestaurantId === null
        ? []
        : [
            {
              ...signature,
              backOfficeRestaurantId: signature.backOfficeRestaurantId,
            },
          ],
    ),
    ({ backOfficeRestaurantId }) => backOfficeRestaurantId,
  );
  const quarantineReasonOf = (
    signature: (typeof signatures)[number],
  ):
    | "missing-back-office-id"
    | "unknown-back-office-id"
    | "re-signature"
    | "crm-duplicate"
    | undefined => {
    if (signature.backOfficeRestaurantId === null) {
      return "missing-back-office-id";
    }
    if (!sentBackOfficeIds.has(signature.backOfficeRestaurantId)) {
      return "unknown-back-office-id";
    }

    const earlier = (
      signaturesByBackOfficeId.get(signature.backOfficeRestaurantId) ?? []
    ).filter(
      ({ signedOn, crmAccountId }) =>
        signedOn <= signature.signedOn &&
        crmAccountId !== signature.crmAccountId,
    );

    if (earlier.length === 0) {
      return undefined;
    }

    return earlier.every(({ crmAccountId }) => {
      const cancelledOn = cancelledOnByAccount.get(crmAccountId);

      return cancelledOn !== undefined && cancelledOn < signature.signedOn;
    })
      ? "re-signature"
      : "crm-duplicate";
  };

  // Signed early enough for their whole 6 months to be in the history, and matched to exactly one
  // back-office restaurant: a quarantined signature counts in no metric (ADR 0003).
  const followedSignatures = signatures.flatMap((signature) =>
    signature.backOfficeRestaurantId !== null &&
    quarantineReasonOf(signature) === undefined &&
    (signaturesByBackOfficeId.get(signature.backOfficeRestaurantId) ?? [])
      .length === 1 &&
    signature.signedOn <= "2026-06-14"
      ? [
          {
            ...signature,
            outcome: outcomeOf(signature.backOfficeRestaurantId),
            cancelledOn: cancelledOnByAccount.get(signature.crmAccountId),
          },
        ]
      : [],
  );

  const shareOf = <TValue>(
    values: ReadonlyArray<TValue>,
    predicate: (value: TValue) => boolean,
  ): number => values.filter(predicate).length / values.length;

  const churnRateOf = (outcome: string): number =>
    shareOf(
      followedSignatures.filter((signature) => signature.outcome === outcome),
      ({ cancelledOn }) => cancelledOn !== undefined,
    );

  it("Given the first day of the history, when it is simulated, then only that day's signatures are sent", () => {
    const [firstDay] = history;

    expect(firstDay?.records.crm.length).toBeGreaterThan(0);
    expect(firstDay?.records["back-office"]).toEqual([]);
    expect(firstDay?.records.bookings).toEqual([]);
  });

  it("Given a day before the history, when it is simulated, then nothing is sent", () => {
    expect(simulateDay({ seed: 42, day: "2025-12-14" })).toEqual({
      day: "2025-12-14",
      records: { crm: [], "back-office": [], bookings: [] },
    });
  });

  it("Given 12 months, when they are simulated, then about 2,200 restaurants are signed for 12 account managers", () => {
    expect(signatures.length).toBeGreaterThanOrEqual(1_900);
    expect(signatures.length).toBeLessThanOrEqual(2_500);
    expect(
      new Set(signatures.map(({ accountManagerId }) => accountManagerId)).size,
    ).toBe(12);
  });

  it("Given 12 months, when they are simulated, then dbt finds every quarantine reason in the records, at about the generated rates", () => {
    const rateOf = (reason: string): number =>
      shareOf(
        signatures,
        (signature) => quarantineReasonOf(signature) === reason,
      );

    expect(rateOf("missing-back-office-id")).toBeGreaterThanOrEqual(0.04);
    expect(rateOf("missing-back-office-id")).toBeLessThanOrEqual(0.06);
    expect(rateOf("unknown-back-office-id")).toBeGreaterThanOrEqual(0.005);
    expect(rateOf("unknown-back-office-id")).toBeLessThanOrEqual(0.015);
    expect(rateOf("crm-duplicate")).toBeGreaterThanOrEqual(0.005);
    expect(rateOf("crm-duplicate")).toBeLessThanOrEqual(0.015);
    expect(rateOf("re-signature")).toBeGreaterThanOrEqual(0.002);
    expect(rateOf("re-signature")).toBeLessThanOrEqual(0.01);
  });

  it("Given 12 months, when they are simulated, then every re-signature and CRM duplicate has its own idempotency key, so ingestion stores it", () => {
    const keys = signatures.map(({ idempotencyKey }) => idempotencyKey);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("Given 12 months, when they are simulated, then about 15% of the signed restaurants stay blocked", () => {
    expect(
      shareOf(followedSignatures, ({ outcome }) => outcome === "blocked"),
    ).toBeGreaterThanOrEqual(0.12);
    expect(
      shareOf(followedSignatures, ({ outcome }) => outcome === "blocked"),
    ).toBeLessThanOrEqual(0.18);
  });

  it("Given 12 months, when they are simulated, then every live restaurant gave its bank details before going live, and most blocked restaurants never did", () => {
    const bankDetailsOnByRestaurant = new Map(
      backOfficeEvents.flatMap((record) =>
        record.type === "bank-details-added"
          ? [
              [
                record.backOfficeRestaurantId,
                Temporal.Instant.from(record.occurredAt)
                  .toZonedDateTimeISO("Europe/Paris")
                  .toPlainDate(),
              ] as const,
            ]
          : [],
      ),
    );
    const restaurantIdsOf = (isBlocked: boolean): Array<string> =>
      followedSignatures.flatMap(({ backOfficeRestaurantId, outcome }) =>
        backOfficeRestaurantId !== null && (outcome === "blocked") === isBlocked
          ? [backOfficeRestaurantId]
          : [],
      );

    for (const backOfficeRestaurantId of restaurantIdsOf(false)) {
      const bankDetailsOn = bankDetailsOnByRestaurant.get(
        backOfficeRestaurantId,
      );
      const liveOn = liveOnByRestaurant.get(backOfficeRestaurantId);

      expect(bankDetailsOn).toBeDefined();
      expect(
        bankDetailsOn !== undefined &&
          liveOn !== undefined &&
          Temporal.PlainDate.compare(bankDetailsOn, liveOn) < 0,
      ).toBe(true);
    }
    expect(
      shareOf(
        restaurantIdsOf(true),
        (backOfficeRestaurantId) =>
          !bankDetailsOnByRestaurant.has(backOfficeRestaurantId),
      ),
    ).toBeGreaterThan(0.5);
  });

  it("Given 12 months, when they are simulated, then both activated and not-activated restaurants are live", () => {
    expect(
      shareOf(followedSignatures, ({ outcome }) => outcome === "activated"),
    ).toBeGreaterThan(0.3);
    expect(
      shareOf(followedSignatures, ({ outcome }) => outcome === "not-activated"),
    ).toBeGreaterThan(0.2);
  });

  it("Given 12 months, when they are simulated, then not-activated restaurants churn within 6 months far more often than activated ones", () => {
    expect(churnRateOf("activated")).toBeGreaterThanOrEqual(0.05);
    expect(churnRateOf("activated")).toBeLessThanOrEqual(0.15);
    expect(churnRateOf("not-activated")).toBeGreaterThanOrEqual(0.28);
    expect(churnRateOf("not-activated")).toBeLessThanOrEqual(0.42);
    expect(churnRateOf("blocked")).toBeGreaterThanOrEqual(0.4);
    expect(churnRateOf("blocked")).toBeLessThanOrEqual(0.6);
  });

  it("Given 12 months, when they are simulated, then about a quarter of the signed restaurants churn, most when their commitment ends", () => {
    // A month anniversary is clamped to the end of a shorter month: 31 January plus 3 months is 30 April.
    const monthsAfterSignature = ({
      signedOn,
      cancelledOn,
    }: {
      readonly signedOn: string;
      readonly cancelledOn: string;
    }): number | undefined =>
      [3, 4, 5].find((months) =>
        Temporal.PlainDate.from(signedOn).add({ months }).equals(cancelledOn),
      );
    const churned = followedSignatures.flatMap(({ signedOn, cancelledOn }) =>
      cancelledOn === undefined
        ? []
        : [{ months: monthsAfterSignature({ signedOn, cancelledOn }) }],
    );

    expect(churned.length / followedSignatures.length).toBeGreaterThanOrEqual(
      0.2,
    );
    expect(churned.length / followedSignatures.length).toBeLessThanOrEqual(0.3);
    for (const { months } of churned) {
      expect(months).toBeDefined();
    }
    expect(
      shareOf(churned, ({ months }) => months === 3),
    ).toBeGreaterThanOrEqual(0.6);
    expect(shareOf(churned, ({ months }) => months === 3)).toBeLessThanOrEqual(
      0.8,
    );
  });
});
