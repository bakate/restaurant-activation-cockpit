import type { CallListQuery } from "../../generated/graphql/graphql";

export type SimilarRestaurants =
  CallListQuery["callList"][number]["similarRestaurants"];

const formatMedian = (value: number): string =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);

// What an account manager can say about what works nearby: medians only, never a restaurant.
export const describeSimilarRestaurants = (
  similarRestaurants: SimilarRestaurants,
): string =>
  similarRestaurants.__typename === "SimilarRestaurantMedians"
    ? `Activated restaurants in ${similarRestaurants.area} (${similarRestaurants.similarRestaurantCount}) have a median of ${formatMedian(similarRestaurants.medianPhotoCount)} photos, ${formatMedian(similarRestaurants.medianWeekendSlotCount)} weekend slots and ${formatMedian(similarRestaurants.medianSeatedBookingCount)} seated bookings in their first 30 days.`
    : `Not enough similar restaurants in ${similarRestaurants.area} to compare.`;
