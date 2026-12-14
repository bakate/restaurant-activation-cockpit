import type { BackOfficeEventRecord } from "@workspace/ingestion-contract/back-office-event";
import type {
  BookingMadeRecord,
  BookingStatusChangedRecord,
} from "@workspace/ingestion-contract/booking";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ingestionProblems } from "#src/modules/ingestion/presentation/http/ingestion-problems";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

const restaurantId = "BO-ZINC0001";

const photosUploaded: BackOfficeEventRecord = {
  idempotencyKey: "back-office-event:EV-1",
  eventId: "EV-1",
  backOfficeRestaurantId: restaurantId,
  occurredAt: "2027-02-20T10:15:00+01:00",
  type: "photos-uploaded",
  photoCount: 12,
};

const backOfficeEvents: ReadonlyArray<BackOfficeEventRecord> = [
  photosUploaded,
  {
    idempotencyKey: "back-office-event:EV-2",
    eventId: "EV-2",
    backOfficeRestaurantId: restaurantId,
    occurredAt: "2027-02-21T11:00:00+01:00",
    type: "menu-published",
    dishCount: 24,
  },
  {
    idempotencyKey: "back-office-event:EV-3",
    eventId: "EV-3",
    backOfficeRestaurantId: restaurantId,
    occurredAt: "2027-02-22T09:30:00+01:00",
    type: "slots-opened",
    weekdaySlotCount: 40,
    weekendSlotCount: 0,
  },
  {
    idempotencyKey: "back-office-event:EV-4",
    eventId: "EV-4",
    backOfficeRestaurantId: restaurantId,
    occurredAt: "2027-02-24T08:00:00+01:00",
    type: "went-live",
  },
];

const bookingMade = (bookingId: string): BookingMadeRecord => ({
  idempotencyKey: `booking:${bookingId}`,
  type: "booking-made",
  bookingId,
  backOfficeRestaurantId: restaurantId,
  bookedFor: "2027-03-02",
  partySize: 4,
  madeAt: "2027-02-27T18:42:00+01:00",
});

const noShowOf = ({
  bookingId,
  reportedAt,
}: {
  readonly bookingId: string;
  readonly reportedAt: string;
}): BookingStatusChangedRecord => ({
  idempotencyKey: `booking-status-change:${bookingId}:no-show`,
  type: "booking-status-changed",
  bookingId,
  backOfficeRestaurantId: restaurantId,
  bookedFor: "2027-03-02",
  status: "no-show",
  reportedAt,
});

const outcomesOf = (body: {
  readonly records: ReadonlyArray<{ readonly outcome: string }>;
}) => body.records.map(({ outcome }) => outcome);

describe("Back-office events and bookings HTTP API", () => {
  let system: SystemUnderTest;

  beforeEach(async () => {
    system = await createSystemUnderTest();
  });

  afterEach(async () => {
    await system.close();
  });

  it("Given a batch of back-office events, when it is sent, then every event lands in the raw schema as received", async () => {
    const response = await system.sendBackOfficeEvents(backOfficeEvents);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      source: "back-office",
      recordCount: 4,
      storedCount: 4,
    });
    expect(await system.storedBackOfficeEvents()).toEqual(
      backOfficeEvents.map(({ idempotencyKey, ...payload }) => ({
        idempotencyKey,
        payload,
      })),
    );
  });

  it.each([
    {
      source: "back-office events",
      send: (system: SystemUnderTest) =>
        system.sendBackOfficeEvents(backOfficeEvents),
      stored: (system: SystemUnderTest) => system.storedBackOfficeEvents(),
    },
    {
      source: "bookings",
      send: (system: SystemUnderTest) =>
        system.sendBookings([bookingMade("BK-1"), bookingMade("BK-2")]),
      stored: (system: SystemUnderTest) => system.storedBookings(),
    },
  ])(
    "Given an ingested batch of $source, when it is replayed, then no record is added and each is reported a duplicate",
    async ({ send, stored }) => {
      const first = await send(system);
      const storedBefore = await stored(system);

      const replay = await send(system);

      expect(replay.status).toBe(201);
      expect(replay.body.importBatch.storedCount).toBe(0);
      expect(outcomesOf(replay.body)).toEqual(
        outcomesOf(first.body).map(() => "duplicate"),
      );
      expect(await stored(system)).toEqual(storedBefore);
      expect(await system.countImportBatches()).toBe(2);
    },
  );

  it("Given a stored booking, when its no-show is reported 3 days after the booked date, then the no-show is a new record and the booking is unchanged", async () => {
    system.setClock("2027-02-27T17:45:00Z");
    await system.sendBookings([bookingMade("BK-1")]);
    const [storedBooking] = await system.storedBookings();

    system.setClock("2027-03-05T09:00:00Z");
    const response = await system.sendBookings([
      noShowOf({ bookingId: "BK-1", reportedAt: "2027-03-05T10:00:00+01:00" }),
    ]);

    expect(response.status).toBe(201);
    expect(outcomesOf(response.body)).toEqual(["stored"]);
    const storedAfter = await system.storedBookings();
    expect(storedAfter).toHaveLength(2);
    expect(storedAfter).toEqual(
      expect.arrayContaining([
        storedBooking,
        {
          idempotencyKey: "booking-status-change:BK-1:no-show",
          payload: expect.objectContaining({
            type: "booking-status-changed",
            bookingId: "BK-1",
            status: "no-show",
          }),
        },
      ]),
    );
  });

  it("Given the clock more than 7 days after the booked date, when a no-show is reported, then it is rejected as late and not stored", async () => {
    system.setClock("2027-03-09T23:00:00Z");

    const response = await system.sendBookings([
      noShowOf({ bookingId: "BK-1", reportedAt: "2027-03-10T00:00:00+01:00" }),
      bookingMade("BK-2"),
    ]);

    expect(response.status).toBe(201);
    expect(response.body.records[0]).toEqual({
      index: 0,
      idempotencyKey: "booking-status-change:BK-1:no-show",
      outcome: "rejected",
      problem: expect.objectContaining({
        type: ingestionProblems.lateBookingStatus.type,
        status: 422,
      }),
    });
    expect(
      (await system.storedBookings()).map(
        ({ idempotencyKey }) => idempotencyKey,
      ),
    ).toEqual(["booking:BK-2"]);
  });

  it.each([
    { case: "a diner name", field: "dinerName", value: "Jeanne Martin" },
    { case: "a payment amount", field: "amountPaid", value: 84.5 },
  ])(
    "Given a booking carrying $case, when it is sent, then it is rejected and nothing of it is stored",
    async ({ field, value }) => {
      const response = await system.sendBookings([
        { ...bookingMade("BK-1"), [field]: value },
      ]);

      expect(response.body.records[0]).toMatchObject({
        outcome: "rejected",
        problem: {
          type: ingestionProblems.invalidRecord.type,
          errors: [
            expect.objectContaining({
              pointer: `/records/0/${field}`,
              code: "unrecognized_key",
            }),
          ],
        },
      });
      expect(await system.storedBookings()).toEqual([]);
    },
  );

  it("Given a back-office event of an unknown type, when it is sent, then only that event is rejected", async () => {
    const response = await system.sendBackOfficeEvents([
      { ...photosUploaded, type: "logo-changed" },
      photosUploaded,
    ]);

    expect(outcomesOf(response.body)).toEqual(["rejected", "stored"]);
    expect(response.body.records[0].problem.type).toBe(
      ingestionProblems.invalidRecord.type,
    );
  });
});
