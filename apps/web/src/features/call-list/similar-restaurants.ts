import type { CallListQuery } from "../../generated/graphql/graphql";
import { formatMedian } from "../../shared/format";

export type SimilarRestaurants =
  CallListQuery["callList"][number]["similarRestaurants"];

export type MedianKey = "photos" | "weekendSlots" | "seatedBookings";

export type Median = {
  readonly key: MedianKey;
  readonly label: string;
  readonly value: string;
};

export type SimilarRestaurantsComparison = {
  readonly caption: string;
  readonly medians: ReadonlyArray<Median>;
};

// What an account manager can say about what works nearby: medians only, never a restaurant.
export const describeSimilarRestaurants = (
  similarRestaurants: SimilarRestaurants,
): SimilarRestaurantsComparison =>
  similarRestaurants.__typename === "SimilarRestaurantMedians"
    ? {
        caption: `Median of ${similarRestaurants.similarRestaurantCount} activated restaurants in ${similarRestaurants.area}, first 30 days`,
        medians: [
          {
            key: "photos",
            label: "photos",
            value: formatMedian(similarRestaurants.medianPhotoCount),
          },
          {
            key: "weekendSlots",
            label: "weekend slots",
            value: formatMedian(similarRestaurants.medianWeekendSlotCount),
          },
          {
            key: "seatedBookings",
            label: "seated bookings",
            value: formatMedian(similarRestaurants.medianSeatedBookingCount),
          },
        ],
      }
    : {
        caption: `Not enough similar restaurants in ${similarRestaurants.area} to compare.`,
        medians: [],
      };
