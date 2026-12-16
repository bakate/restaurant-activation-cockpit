import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  type BlockedRestaurant,
  byOldestSignatureFirst,
} from "#src/modules/activation/domain/blocked-restaurant";

// The onboarding team's list: every blocked restaurant, the longest wait first. It holds a
// restaurant until it goes live, whoever its account manager is.
export class GetBlockedRestaurantsUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
    },
  ) {}

  async execute(): Promise<Array<BlockedRestaurant>> {
    const restaurants =
      await this.dependencies.activationReadModel.blockedRestaurants();

    return restaurants.toSorted(byOldestSignatureFirst);
  }
}
