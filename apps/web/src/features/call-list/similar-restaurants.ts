import type { CallListQuery } from "../../generated/graphql/graphql";
import type { Messages } from "../../shared/i18n/fr";

export type SimilarRestaurants =
  CallListQuery["callList"][number]["similarRestaurants"];

export type MedianKey = "photos" | "weekendSlots" | "seatedBookings";

export type Median = { readonly key: MedianKey; readonly text: string };

export type SimilarRestaurantsComparison = {
  readonly caption: string;
  readonly medians: ReadonlyArray<Median>;
};

// What an account manager can say about what works nearby: medians only, never a restaurant.
export const describeSimilarRestaurants = (
  similarRestaurants: SimilarRestaurants,
  t: Messages,
): SimilarRestaurantsComparison => {
  const words = t.callList.similarRestaurants;

  return similarRestaurants.__typename === "SimilarRestaurantMedians"
    ? {
        caption: words.caption({
          count: similarRestaurants.similarRestaurantCount,
          area: similarRestaurants.area,
        }),
        medians: [
          {
            key: "photos",
            text: words.medians.photos(similarRestaurants.medianPhotoCount),
          },
          {
            key: "weekendSlots",
            text: words.medians.weekendSlots(
              similarRestaurants.medianWeekendSlotCount,
            ),
          },
          {
            key: "seatedBookings",
            text: words.medians.seatedBookings(
              similarRestaurants.medianSeatedBookingCount,
            ),
          },
        ],
      }
    : { caption: words.notEnough(similarRestaurants.area), medians: [] };
};
