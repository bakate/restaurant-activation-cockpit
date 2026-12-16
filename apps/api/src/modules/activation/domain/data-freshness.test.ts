import { describe, expect, it } from "vitest";

import { describeDataFreshness } from "./data-freshness";

const lastSync = {
  syncedAt: Temporal.Instant.from("2026-12-14T20:30:00Z"),
  asOfDay: "2026-12-14",
};

describe("Data freshness", () => {
  it("Given a sync 36 hours old, when its freshness is described, then it is not stale yet", () => {
    expect(
      describeDataFreshness({
        lastSync,
        now: Temporal.Instant.from("2026-12-16T08:30:00Z"),
      }),
    ).toEqual({ ...lastSync, isStale: false });
  });

  it("Given a sync more than 36 hours old, when its freshness is described, then it is stale", () => {
    expect(
      describeDataFreshness({
        lastSync,
        now: Temporal.Instant.from("2026-12-16T08:30:01Z"),
      }).isStale,
    ).toBe(true);
  });
});
