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
// The numbers behind a reason, as dbt or the API computed them: the cockpit puts them into words in the
// visitor's language (ADR 0006). A reason the API does not know yet has none.
export type ReasonFacts =
  | {
      readonly kind: "booking_pace_below_trajectory";
      readonly seatedBookingCount: number;
      readonly expectedSeatedBookingCount: number;
      readonly daysIntoWindow: number;
      readonly daysLeftInWindow: number;
      readonly seatedBookingsNeeded: number;
      readonly activationSeatedBookingThreshold: number;
      readonly activationWindowDays: number;
    }
  | {
      readonly kind: "provisional_activation_lost";
      readonly seatedBookingCount: number;
      readonly lateNoShowCount: number;
      readonly activationSeatedBookingThreshold: number;
    }
  | {
      readonly kind: "no_weekend_slots_open";
      readonly weekendSlotCount: number;
    }
  | { readonly kind: "no_menu"; readonly dishCount: number }
  | { readonly kind: "no_photos"; readonly photoCount: number }
  // The API's own reason (ADR 0004): no follow-up recorded, so no number behind it.
  | { readonly kind: "no_follow_up_yet" }
  | { readonly kind: "other" };

export type Reason = {
  readonly restaurantId: string;
  readonly code: string;
  readonly weight: number;
  // dbt's English text: the reference for the MCP server and the drafts.
  readonly explanation: string;
  readonly action: string;
  readonly facts: ReasonFacts;
};

// A reason of the reason catalog, as the settings file weighs it: the API reads those it computes
// itself there, never in the settings file (ADR 0004).
export type ReasonCatalogEntry = {
  readonly code: string;
  readonly weight: number;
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
