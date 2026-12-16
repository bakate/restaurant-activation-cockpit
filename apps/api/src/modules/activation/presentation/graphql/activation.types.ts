import {
  createUnionType,
  Field,
  Float,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";

import type { DataFreshness } from "#src/modules/activation/domain/data-freshness";
import type {
  Reason,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";

export enum ActivationStateType {
  ACTIVATED = "activated",
  NOT_ACTIVATED = "not_activated",
}

registerEnumType(ActivationStateType, {
  name: "ActivationState",
  description:
    "Activated at 10 seated bookings within 30 days of going live (ADR 0001).",
});

@ObjectType("Reason", {
  description:
    "One fact behind an activation score, with its weight and the action that fixes it.",
})
export class ReasonType {
  @Field(() => String, { description: "The reason's code, such as no_photos." })
  code!: string;

  @Field(() => Int, { description: "The points it adds to the score." })
  weight!: number;

  @Field(() => String, { description: "The fact, with the numbers behind it." })
  explanation!: string;

  @Field(() => String, {
    description: "What to ask the restaurant for on the call.",
  })
  action!: string;
}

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

  @Field(() => [ReasonType], {
    description: "The reasons of its activation score, the weightiest first.",
  })
  reasons!: ReadonlyArray<Reason>;

  @Field(() => SimilarRestaurantsUnion)
  similarRestaurants!: SimilarRestaurants;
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
