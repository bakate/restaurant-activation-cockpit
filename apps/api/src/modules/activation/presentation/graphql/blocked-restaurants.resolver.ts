import { Inject } from "@nestjs/common";
import { Query, Resolver } from "@nestjs/graphql";

import { GetBlockedRestaurantsUseCase } from "#src/modules/activation/application/use-cases/get-blocked-restaurants.use-case";
import { AllowedRoles } from "#src/modules/personas/presentation/graphql/persona-access";
import {
  BlockedRestaurantType,
  toBlockedRestaurantType,
} from "./blocked-restaurants.types";

// What the onboarding team reads: read only, it records nothing. It reads neither a call list
// nor the team view.
@Resolver()
export class BlockedRestaurantsResolver {
  constructor(
    @Inject(GetBlockedRestaurantsUseCase)
    private readonly getBlockedRestaurantsUseCase: GetBlockedRestaurantsUseCase,
  ) {}

  @Query(() => [BlockedRestaurantType], {
    description:
      "Every blocked restaurant, the longest since its signature first, with what its profile misses. Not capped.",
  })
  @AllowedRoles("onboarding_team")
  async blockedRestaurants(): Promise<Array<BlockedRestaurantType>> {
    const restaurants = await this.getBlockedRestaurantsUseCase.execute();

    return restaurants.map(toBlockedRestaurantType);
  }
}
