import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import type { FollowUpRepository } from "#src/modules/activation/application/ports/follow-up-repository.port";
import type {
  FollowUp,
  FollowUpOutcome,
  FollowUpType,
} from "#src/modules/activation/domain/follow-up";
import type { Persona } from "#src/modules/personas/domain/persona";
import type { Clock } from "#src/shared/application/ports/clock";

export type RecordFollowUpCommand = {
  readonly persona: Persona;
  readonly restaurantId: string;
  readonly type: FollowUpType;
  readonly outcome: FollowUpOutcome;
  readonly note: string;
};

// An expected failure, not an error: the restaurant is not in the account manager's portfolio,
// or does not exist, which the answer does not tell apart.
export type RecordFollowUpResult =
  | { readonly kind: "recorded"; readonly followUp: FollowUp }
  | {
      readonly kind: "restaurant_not_in_portfolio";
      readonly restaurantId: string;
    };

// An account manager records a follow-up of a restaurant they own, dated when the cockpit
// receives it. The next read of the call list already counts it.
export class RecordFollowUpUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
      readonly followUpRepository: FollowUpRepository;
      readonly clock: Clock;
    },
  ) {}

  async execute({
    persona,
    restaurantId,
    type,
    outcome,
    note,
  }: RecordFollowUpCommand): Promise<RecordFollowUpResult> {
    const { activationReadModel, followUpRepository, clock } =
      this.dependencies;
    const isInPortfolio = await activationReadModel.isInPortfolio({
      restaurantId,
      accountManagerId: persona.id,
    });
    if (!isInPortfolio) {
      return { kind: "restaurant_not_in_portfolio", restaurantId };
    }

    const followUp = await followUpRepository.record({
      restaurantId,
      accountManagerId: persona.id,
      type,
      outcome,
      note,
      followedUpAt: clock.now(),
    });

    return { kind: "recorded", followUp };
  }
}
