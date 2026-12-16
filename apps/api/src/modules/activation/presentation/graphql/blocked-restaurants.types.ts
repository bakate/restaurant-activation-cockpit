import { Field, ID, Int, ObjectType, registerEnumType } from "@nestjs/graphql";

import type {
  BlockedRestaurant,
  OnboardingItem,
} from "#src/modules/activation/domain/blocked-restaurant";

export enum OnboardingItemEnum {
  MENU = "menu",
  BANK_DETAILS = "bank_details",
  PHOTOS = "photos",
}

registerEnumType(OnboardingItemEnum, {
  name: "OnboardingItem",
  description:
    "What a blocked restaurant's profile can miss before it goes live. Bank details are only known as given or not.",
});

const onboardingItemEnumOf = {
  menu: OnboardingItemEnum.MENU,
  bank_details: OnboardingItemEnum.BANK_DETAILS,
  photos: OnboardingItemEnum.PHOTOS,
} as const satisfies Record<OnboardingItem, OnboardingItemEnum>;

@ObjectType("BlockedRestaurant", {
  description:
    "A signed restaurant not live 14 days after its signature, and not churned, as of the last sync.",
})
export class BlockedRestaurantType {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String)
  city!: string;

  @Field(() => String, { description: "The day of its signature, in Paris." })
  signedOn!: string;

  @Field(() => Int, {
    description: "From the signature to the day of the data.",
  })
  daysSinceSignature!: number;

  @Field(() => [OnboardingItemEnum], {
    description: "Empty when its profile misses none of them.",
  })
  missingItems!: ReadonlyArray<OnboardingItemEnum>;
}

export const toBlockedRestaurantType = ({
  missingItems,
  ...restaurant
}: BlockedRestaurant): BlockedRestaurantType => ({
  ...restaurant,
  missingItems: missingItems.map((item) => onboardingItemEnumOf[item]),
});
