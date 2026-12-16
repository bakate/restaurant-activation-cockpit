import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import type { FollowUpRepository } from "#src/modules/activation/application/ports/follow-up-repository.port";
import {
  buildCallList,
  type CallListEntry,
  noFollowUpYetCode,
} from "#src/modules/activation/domain/call-list";
import type { Clock } from "#src/shared/application/ports/clock";

// The call lists of one or many account managers, each scoped to its portfolio: their candidates,
// then the reasons, similar restaurants and follow-ups of all of them in one read each, however
// long the lists. The domain builds the score and the order from these facts, follow-ups included
// (ADR 0004).
export class GetCallListUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
      readonly followUpRepository: FollowUpRepository;
      readonly clock: Clock;
    },
  ) {}

  // The one source of every call list the API shows: an account manager's own, the overdue
  // restaurants a team lead opens, and the team view's counts, so they never disagree. The caller
  // has checked who may read them. Entries of several account managers come in one call order.
  async execute({
    accountManagerIds,
  }: {
    readonly accountManagerIds: ReadonlyArray<string>;
  }): Promise<Array<CallListEntry>> {
    const { activationReadModel, followUpRepository, clock } =
      this.dependencies;
    // An account manager's id is the one their restaurants carry (ADR 0005): another persona's
    // names no restaurant, so it reads an empty list.
    const candidates =
      await activationReadModel.callListCandidatesOf(accountManagerIds);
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
