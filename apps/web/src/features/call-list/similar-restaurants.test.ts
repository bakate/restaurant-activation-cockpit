import { describe, expect, it } from "vitest";

import { createFormat } from "../../shared/format";
import { catalogs } from "../../shared/i18n/catalogs";
import { describeSimilarRestaurants } from "./similar-restaurants";

const french = catalogs.fr(createFormat("fr"));
const english = catalogs.en(createFormat("en"));

const medians = {
  __typename: "SimilarRestaurantMedians",
  area: "Lyon 1er",
  similarRestaurantCount: 7,
  medianPhotoCount: 12,
  medianWeekendSlotCount: 6.5,
  medianSeatedBookingCount: 18,
} as const;

describe("Similar restaurants", () => {
  it("Given enough similar restaurants, when the comparison is described in French, then it names the group and lists their medians", () => {
    expect(describeSimilarRestaurants(medians, french)).toEqual({
      caption:
        "Médiane de 7 restaurants activés à Lyon 1er, sur leurs 30 premiers jours",
      medians: [
        { key: "photos", text: "12 photos" },
        { key: "weekendSlots", text: "6,5 créneaux le week-end" },
        { key: "seatedBookings", text: "18 réservations honorées" },
      ],
    });
  });

  it("Given the same comparison in English, when described, then it reads in English", () => {
    expect(describeSimilarRestaurants(medians, english).medians[1]).toEqual({
      key: "weekendSlots",
      text: "6.5 weekend slots",
    });
  });

  it("Given too few similar restaurants, when the comparison is described, then it says so, with no number", () => {
    expect(
      describeSimilarRestaurants(
        {
          __typename: "NotEnoughSimilarRestaurants",
          area: "Lille",
          similarRestaurantCount: 3,
        },
        french,
      ),
    ).toEqual({
      caption: "Pas assez de restaurants comparables à Lille pour comparer.",
      medians: [],
    });
  });
});
