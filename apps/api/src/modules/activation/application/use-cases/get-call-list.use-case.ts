import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  buildCallList,
  type CallListEntry,
} from "#src/modules/activation/domain/call-list";
import type { Persona } from "#src/modules/personas/domain/persona";

// An account manager's call list, scoped to their own portfolio: its candidates, then the reasons
// and similar restaurants of all of them in one read each, however long the list. The domain
// builds the score and the order from these facts; follow-ups join them with their reason.
export class GetCallListUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
    },
  ) {}

  async execute({
    persona,
  }: {
    readonly persona: Persona;
  }): Promise<Array<CallListEntry>> {
    const { activationReadModel } = this.dependencies;
    // An account manager's id is the one their restaurants carry (ADR 0005): another persona's
    // names no restaurant, so it reads an empty list.
    const candidates = await activationReadModel.callListCandidatesOf(
      persona.id,
    );
    const restaurantIds = candidates.map(({ restaurant }) => restaurant.id);
    const [reasons, similarRestaurants] = await Promise.all([
      activationReadModel.reasonsOf(restaurantIds),
      activationReadModel.similarRestaurantsOf(restaurantIds),
    ]);

    return buildCallList({ candidates, reasons, similarRestaurants });
  }
}
