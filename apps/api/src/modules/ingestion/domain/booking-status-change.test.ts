import { describe, expect, it } from "vitest";

import { isReportedTooLate } from "./booking-status-change";

const bookedFor = Temporal.PlainDate.from("2027-03-02");

describe("A booking status is reported too late more than 7 days after the booked date, in Paris", () => {
  it.each([
    {
      case: "on the booked date",
      receivedAt: "2027-03-02T21:00:00+01:00[Europe/Paris]",
      tooLate: false,
    },
    {
      case: "on the 7th day, just before midnight",
      receivedAt: "2027-03-09T23:59:59.999+01:00[Europe/Paris]",
      tooLate: false,
    },
    {
      case: "at midnight of the 8th day",
      receivedAt: "2027-03-10T00:00:00+01:00[Europe/Paris]",
      tooLate: true,
    },
    {
      case: "on the 8th day in Paris, still the 7th in UTC",
      receivedAt: "2027-03-09T23:30:00Z",
      tooLate: true,
    },
    {
      case: "weeks later",
      receivedAt: "2027-04-01T09:00:00+02:00[Europe/Paris]",
      tooLate: true,
    },
  ])(
    "Given a booked date, when its status is received $case, then too late is $tooLate",
    ({ receivedAt, tooLate }) => {
      expect(
        isReportedTooLate({
          bookedFor,
          receivedAt: Temporal.Instant.from(receivedAt),
        }),
      ).toBe(tooLate);
    },
  );
});
