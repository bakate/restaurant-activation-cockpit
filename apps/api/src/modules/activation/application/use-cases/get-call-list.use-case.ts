import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import type { FollowUpRepository } from "#src/modules/activation/application/ports/follow-up-repository.port";
import {
  buildCallList,
  type CallListEntry,
  noFollowUpYetCode,
} from "#src/modules/activation/domain/call-list";
import type { Persona } from "#src/modules/personas/domain/persona";
import type { Clock } from "#src/shared/application/ports/clock";

// An account manager's call list, scoped to their own portfolio: its candidates, then the reasons,
// similar restaurants and follow-ups of all of them in one read each, however long the list. The
// domain builds the score and the order from these facts, follow-ups included (ADR 0004).
export class GetCallListUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
      readonly followUpRepository: FollowUpRepository;
      readonly clock: Clock;
    },
  ) {}

  async execute({
    persona,
  }: {
    readonly persona: Persona;
  }): Promise<Array<CallListEntry>> {
    const { activationReadModel, followUpRepository, clock } =
      this.dependencies;
    // An account manager's id is the one their restaurants carry (ADR 0005): another persona's
    // names no restaurant, so it reads an empty list.
    const candidates = await activationReadModel.callListCandidatesOf(
      persona.id,
    );
    const restaurantIds = candidates.map(({ restaurant }) => restaurant.id);
    const [reasons, similarRestaurants, followUps, noFollowUpYet] =
      await Promise.all([
        activationReadModel.reasonsOf(restaurantIds),
        activationReadModel.similarRestaurantsOf(restaurantIds),
        followUpRepository.followUpsOf(restaurantIds),
        activationReadModel.reasonCatalogEntry(noFollowUpYetCode),
      ]);

    return buildCallList({
      candidates,
      reasons,
      similarRestaurants,
      followUps,
      noFollowUpYet,
      now: clock.now(),
    });
  }
}
