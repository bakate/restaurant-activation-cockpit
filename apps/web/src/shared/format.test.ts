import { describe, expect, it } from "vitest";

import { formatCount, formatDay, formatMedian } from "./format";

describe("Formats", () => {
  it.each([
    [0, "0 seated bookings"],
    [1, "1 seated booking"],
    [2, "2 seated bookings"],
  ])("Given %i, when counted, then it reads %s", (count, expected) => {
    expect(
      formatCount(count, { one: "seated booking", other: "seated bookings" }),
    ).toBe(expected);
  });

  it("Given a median, when formatted, then it keeps at most one decimal", () => {
    expect([12, 6.5, 18.25].map(formatMedian)).toEqual(["12", "6.5", "18.3"]);
  });

  it("Given a day, when formatted, then it reads as a short date, whatever the time zone", () => {
    expect(formatDay("2026-05-30")).toBe("30 May 2026");
  });
});
