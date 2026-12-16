import { describe, expect, it } from "vitest";

import { describeSimilarRestaurants } from "./similar-restaurants";

describe("Similar restaurants", () => {
  it("Given enough similar restaurants, when the comparison is described, then it quotes their medians", () => {
    expect(
      describeSimilarRestaurants({
        __typename: "SimilarRestaurantMedians",
        area: "Lyon 1er",
        similarRestaurantCount: 7,
        medianPhotoCount: 12,
        medianWeekendSlotCount: 6.5,
        medianSeatedBookingCount: 18,
      }),
    ).toBe(
      "Activated restaurants in Lyon 1er (7) have a median of 12 photos, 6.5 weekend slots and 18 seated bookings in their first 30 days.",
    );
  });

  it("Given too few similar restaurants, when the comparison is described, then it says so, with no number", () => {
    expect(
      describeSimilarRestaurants({
        __typename: "NotEnoughSimilarRestaurants",
        area: "Lille",
        similarRestaurantCount: 3,
      }),
    ).toBe("Not enough similar restaurants in Lille to compare.");
  });
});
