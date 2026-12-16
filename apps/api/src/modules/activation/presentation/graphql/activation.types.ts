import {
  createUnionType,
  Field,
  Float,
  ID,
  Int,
  InterfaceType,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";

import type { CallListEntry } from "#src/modules/activation/domain/call-list";
import type { DataFreshness } from "#src/modules/activation/domain/data-freshness";
import type {
  Reason,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";
import {
  RecordedFollowUpType,
  toRecordedFollowUpType,
} from "./follow-up.types";

export enum ActivationStateType {
  ACTIVATED = "activated",
  NOT_ACTIVATED = "not_activated",
}

registerEnumType(ActivationStateType, {
  name: "ActivationState",
  description:
    "Activated at 10 seated bookings within 30 days of going live (ADR 0001).",
});

// A reason as GraphQL reads it: its facts beside its code, so each type exposes its own numbers.
export type ReasonGraph = Omit<Reason, "facts"> & Reason["facts"];

export const toReasonGraph = ({ facts, ...reason }: Reason): ReasonGraph => ({
  ...reason,
  ...facts,
});

@InterfaceType("Reason", {
  description:
    "One fact behind an activation score, with its weight. Each type carries the numbers the cockpit puts into words (ADR 0006).",
  resolveType: (reason: ReasonGraph) => reasonTypeByKind[reason.kind],
})
export abstract class ReasonInterface {
  @Field(() => String, { description: "The reason's code, such as no_photos." })
  code!: string;

  @Field(() => Int, { description: "The points it adds to the score." })
  weight!: number;

  @Field(() => String, {
    description:
      "dbt's English explanation: the reference text, shown for a reason the cockpit does not know.",
  })
  explanation!: string;

  @Field(() => String, {
    description: "dbt's English action: what to ask for on the call.",
  })
  action!: string;
}

@ObjectType("BookingPaceBelowTrajectoryReason", {
  implements: () => [ReasonInterface],
  description:
    "Fewer seated bookings than the straight line to the threshold by the end of the window.",
})
export class BookingPaceBelowTrajectoryReasonType extends ReasonInterface {
  @Field(() => Int)
  seatedBookingCount!: number;

  @Field(() => Float)
  expectedSeatedBookingCount!: number;

  @Field(() => Int, { description: "Days since going live, up to the window." })
  daysIntoWindow!: number;

  @Field(() => Int)
  daysLeftInWindow!: number;

  @Field(() => Int)
  seatedBookingsNeeded!: number;

  @Field(() => Int)
  activationSeatedBookingThreshold!: number;

  @Field(() => Int)
  activationWindowDays!: number;
}

@ObjectType("ProvisionalActivationLostReason", {
  implements: () => [ReasonInterface],
  description: "Late no-shows took it back under the threshold.",
})
export class ProvisionalActivationLostReasonType extends ReasonInterface {
  @Field(() => Int)
  seatedBookingCount!: number;

  @Field(() => Int)
  lateNoShowCount!: number;

  @Field(() => Int)
  activationSeatedBookingThreshold!: number;
}

@ObjectType("NoWeekendSlotsOpenReason", { implements: () => [ReasonInterface] })
export class NoWeekendSlotsOpenReasonType extends ReasonInterface {
  @Field(() => Int)
  weekendSlotCount!: number;
}

@ObjectType("NoMenuReason", { implements: () => [ReasonInterface] })
export class NoMenuReasonType extends ReasonInterface {
  @Field(() => Int)
  dishCount!: number;
}

@ObjectType("NoPhotosReason", { implements: () => [ReasonInterface] })
export class NoPhotosReasonType extends ReasonInterface {
  @Field(() => Int)
  photoCount!: number;
}

@ObjectType("NoFollowUpYetReason", {
  implements: () => [ReasonInterface],
  description:
    "No follow-up recorded for the restaurant: the API adds it when the call list is read (ADR 0004).",
})
export class NoFollowUpYetReasonType extends ReasonInterface {}

@ObjectType("OtherReason", {
  implements: () => [ReasonInterface],
  description:
    "A reason the API does not know yet: its code and dbt's text only.",
})
export class OtherReasonType extends ReasonInterface {}

const reasonTypeByKind = {
  booking_pace_below_trajectory: BookingPaceBelowTrajectoryReasonType,
  provisional_activation_lost: ProvisionalActivationLostReasonType,
  no_weekend_slots_open: NoWeekendSlotsOpenReasonType,
  no_menu: NoMenuReasonType,
  no_photos: NoPhotosReasonType,
  no_follow_up_yet: NoFollowUpYetReasonType,
  other: OtherReasonType,
} as const satisfies Record<ReasonGraph["kind"], typeof ReasonInterface>;

@ObjectType("SimilarRestaurantMedians", {
  description:
    "The medians of the activated restaurants of the area whose activation is final.",
})
export class SimilarRestaurantMediansType {
  @Field(() => String)
  area!: string;

  @Field(() => Int)
  similarRestaurantCount!: number;

  @Field(() => Float)
  medianPhotoCount!: number;

  @Field(() => Float)
  medianWeekendSlotCount!: number;

  @Field(() => Float, {
    description: "Seated bookings within the activation window.",
  })
  medianSeatedBookingCount!: number;
}

@ObjectType("NotEnoughSimilarRestaurants", {
  description:
    "Too few activated restaurants in the area to quote a median: their count only.",
})
export class NotEnoughSimilarRestaurantsType {
  @Field(() => String)
  area!: string;

  @Field(() => Int)
  similarRestaurantCount!: number;
}

export const SimilarRestaurantsUnion = createUnionType({
  name: "SimilarRestaurants",
  description: "What works nearby. Never names a restaurant.",
  types: () =>
    [SimilarRestaurantMediansType, NotEnoughSimilarRestaurantsType] as const,
  resolveType: (similarRestaurants: SimilarRestaurants) =>
    similarRestaurants.kind === "medians"
      ? SimilarRestaurantMediansType
      : NotEnoughSimilarRestaurantsType,
});

@ObjectType("Restaurant", {
  description: "A live restaurant of a portfolio, as of the last sync.",
})
export class RestaurantType {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String)
  city!: string;

  @Field(() => String, {
    description: "The day it went live, day 0 of its window.",
  })
  wentLiveOn!: string;

  @Field(() => Int)
  daysSinceLive!: number;

  @Field(() => Int, {
    description: "Seated bookings within the activation window.",
  })
  seatedBookingCount!: number;

  @Field(() => ActivationStateType)
  activationState!: ActivationStateType;

  @Field(() => Boolean, { description: "Can still change until day 37." })
  isActivationProvisional!: boolean;

  @Field(() => Boolean)
  isChurned!: boolean;
}

@ObjectType("CallListEntry", {
  description:
    "An at-risk restaurant to call: live, not churned, still in its commitment.",
})
export class CallListEntryType {
  @Field(() => RestaurantType)
  restaurant!: Restaurant;

  @Field(() => Int, {
    description: "The sum of the weights of its reasons (ADR 0004).",
  })
  activationScore!: number;

  @Field(() => String, { description: "The day its commitment ends." })
  commitmentEndsOn!: string;

  @Field(() => Int)
  daysLeftInCommitment!: number;

  @Field(() => [ReasonInterface], {
    description: "The reasons of its activation score, the weightiest first.",
  })
  reasons!: ReadonlyArray<ReasonGraph>;

  @Field(() => SimilarRestaurantsUnion)
  similarRestaurants!: SimilarRestaurants;

  @Field(() => [RecordedFollowUpType], {
    description:
      "Every follow-up of the restaurant, by any account manager, the latest first.",
  })
  followUps!: ReadonlyArray<RecordedFollowUpType>;

  @Field(() => Boolean, {
    description: "No follow-up, reached or not, in the last 7 days.",
  })
  isFollowUpOverdue!: boolean;
}

@ObjectType("DataFreshness", {
  description: "The date of the data: the last successful sync.",
})
export class DataFreshnessType {
  @Field(() => String, {
    description: "When the last successful sync committed (ISO 8601).",
  })
  syncedAt!: string;

  @Field(() => String, {
    nullable: true,
    description: "The day the data describes.",
  })
  asOfDay!: string | null;

  @Field(() => Boolean, { description: "Older than 36 hours: show a banner." })
  isStale!: boolean;
}

export const toDataFreshnessType = ({
  syncedAt,
  asOfDay,
  isStale,
}: DataFreshness): DataFreshnessType => ({
  syncedAt: syncedAt.toString(),
  asOfDay,
  isStale,
});

export const toCallListEntryType = (
  entry: CallListEntry,
): CallListEntryType => ({
  ...entry,
  reasons: entry.reasons.map(toReasonGraph),
  followUps: entry.followUps.map(toRecordedFollowUpType),
});
