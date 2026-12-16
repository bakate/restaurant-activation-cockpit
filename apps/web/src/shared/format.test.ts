import { describe, expect, it } from "vitest";

import { createFormat } from "./format";

const french = createFormat("fr");
const english = createFormat("en");

const seatedBooking = {
  fr: { one: "réservation honorée", other: "réservations honorées" },
  en: { one: "seated booking", other: "seated bookings" },
};

describe("Formats", () => {
  it.each([
    [0, "0 réservation honorée"],
    [1, "1 réservation honorée"],
    [2, "2 réservations honorées"],
  ])(
    "Given %i in French, when counted, then it reads %s: zero takes the singular",
    (count, expected) => {
      expect(french.count(count, seatedBooking.fr)).toBe(expected);
    },
  );

  it.each([
    [0, "0 seated bookings"],
    [1, "1 seated booking"],
    [2, "2 seated bookings"],
  ])(
    "Given %i in English, when counted, then it reads %s",
    (count, expected) => {
      expect(english.count(count, seatedBooking.en)).toBe(expected);
    },
  );

  it("Given a median, when formatted, then it keeps at most one decimal, with the locale's separator", () => {
    expect([12, 6.5, 18.25].map(french.number)).toEqual(["12", "6,5", "18,3"]);
    expect([12, 6.5, 18.25].map(english.number)).toEqual(["12", "6.5", "18.3"]);
  });

  it("Given a day, when formatted, then it reads as a short date in the locale, whatever the time zone", () => {
    expect(french.day("2026-05-30")).toBe("30 mai 2026");
    expect(english.day("2026-05-30")).toBe("30 May 2026");
  });

  it("Given an instant, when formatted, then it reads in Paris time", () => {
    expect(french.instant("2026-12-16T00:27:00Z")).toBe("16 déc. 2026, 01:27");
    expect(english.instant("2026-12-16T00:27:00Z")).toBe("16 Dec 2026, 01:27");
  });

  it("Given a rate, when formatted, then it reads as a percentage with at most one decimal, spaced as the locale spaces it", () => {
    // French puts a no-break space before the sign, so it never wraps alone.
    expect([0.65, 0.3571, 0].map(french.percent)).toEqual([
      "65\u00a0%",
      "35,7\u00a0%",
      "0\u00a0%",
    ]);
    expect([0.65, 0.3571, 0].map(english.percent)).toEqual([
      "65%",
      "35.7%",
      "0%",
    ]);
  });

  it("Given the first day of a cohort, when formatted, then it reads as its month, whatever the time zone", () => {
    expect(french.month("2027-02-01")).toBe("février 2027");
    expect(english.month("2027-02-01")).toBe("February 2027");
  });

  it("Given the first day of a cohort, when formatted short, then it reads as its abbreviated month, whatever the time zone", () => {
    expect(french.shortMonth("2027-02-01")).toBe("févr. 2027");
    expect(english.shortMonth("2027-02-01")).toBe("Feb 2027");
  });
});
