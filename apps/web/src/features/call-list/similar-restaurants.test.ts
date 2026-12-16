import { describe, expect, it } from "vitest";

import { describeSimilarRestaurants } from "./similar-restaurants";

describe("Similar restaurants", () => {
  it("Given enough similar restaurants, when the comparison is described, then it names the group and lists their medians", () => {
    expect(
      describeSimilarRestaurants({
        __typename: "SimilarRestaurantMedians",
        area: "Lyon 1er",
        similarRestaurantCount: 7,
        medianPhotoCount: 12,
        medianWeekendSlotCount: 6.5,
        medianSeatedBookingCount: 18,
      }),
    ).toEqual({
      caption: "Median of 7 activated restaurants in Lyon 1er, first 30 days",
      medians: [
        { key: "photos", label: "photos", value: "12" },
        { key: "weekendSlots", label: "weekend slots", value: "6.5" },
        { key: "seatedBookings", label: "seated bookings", value: "18" },
      ],
    });
  });

  it("Given too few similar restaurants, when the comparison is described, then it says so, with no number", () => {
    expect(
      describeSimilarRestaurants({
        __typename: "NotEnoughSimilarRestaurants",
        area: "Lille",
        similarRestaurantCount: 3,
      }),
    ).toEqual({
      caption: "Not enough similar restaurants in Lille to compare.",
      medians: [],
    });
  });
});
