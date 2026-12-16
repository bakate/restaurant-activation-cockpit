import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  byLatestCohortFirst,
  type Cohort,
} from "#src/modules/activation/domain/cohort";

// Every monthly cohort going live, the latest first: the north star, the 6-month churn of
// activated and not-activated restaurants beside it. dbt computes both over all the teams.
export class GetCohortsUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
    },
  ) {}

  async execute(): Promise<Array<Cohort>> {
    const cohorts = await this.dependencies.activationReadModel.cohorts();

    return cohorts.toSorted(byLatestCohortFirst);
  }
}
