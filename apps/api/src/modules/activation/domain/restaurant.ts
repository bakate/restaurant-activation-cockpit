export type ActivationState = "activated" | "not_activated";

// A live restaurant of a portfolio, as the last sync describes it (ADR 0001).
export type Restaurant = {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly wentLiveOn: string;
  readonly daysSinceLive: number;
  readonly seatedBookingCount: number;
  readonly activationState: ActivationState;
  readonly isActivationProvisional: boolean;
  readonly isChurned: boolean;
};

// One fact behind an activation score, with its weight and the action that fixes it (ADR 0004).
export type Reason = {
  readonly restaurantId: string;
  readonly code: string;
  readonly weight: number;
  readonly explanation: string;
  readonly action: string;
};

// The weightiest reason first: the one to raise first on the call.
export const byWeightDescending = (left: Reason, right: Reason): number =>
  right.weight - left.weight || left.code.localeCompare(right.code);

// What works nearby: the medians of the activated restaurants of the area, or only their count
// when they are too few to quote. Never a restaurant's name.
export type SimilarRestaurants =
  | {
      readonly kind: "medians";
      readonly restaurantId: string;
      readonly area: string;
      readonly similarRestaurantCount: number;
      readonly medianPhotoCount: number;
      readonly medianWeekendSlotCount: number;
      readonly medianSeatedBookingCount: number;
    }
  | {
      readonly kind: "not_enough";
      readonly restaurantId: string;
      readonly area: string;
      readonly similarRestaurantCount: number;
    };
