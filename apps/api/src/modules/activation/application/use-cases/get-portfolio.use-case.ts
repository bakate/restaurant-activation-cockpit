import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import type { Restaurant } from "#src/modules/activation/domain/restaurant";
import type { Persona } from "#src/modules/personas/domain/persona";

// Every live restaurant an account manager owns, activated or not, by name: where they look one
// up before an inbound call.
export class GetPortfolioUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
    },
  ) {}

  async execute({
    persona,
  }: {
    readonly persona: Persona;
  }): Promise<Array<Restaurant>> {
    // Another persona's id names no restaurant (ADR 0005): it reads an empty portfolio.
    const restaurants = await this.dependencies.activationReadModel.portfolioOf(
      persona.id,
    );

    return restaurants.toSorted(
      (left, right) =>
        left.name.localeCompare(right.name, "fr") ||
        left.id.localeCompare(right.id),
    );
  }
}
