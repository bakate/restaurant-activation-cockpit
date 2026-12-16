import { Inject } from "@nestjs/common";
import { Query, Resolver } from "@nestjs/graphql";

import { GetQuarantineCountsUseCase } from "#src/modules/activation/application/use-cases/get-quarantine-counts.use-case";
import type { QuarantineCount } from "#src/modules/activation/domain/quarantine";
import { AllowedRoles } from "#src/modules/personas/presentation/graphql/persona-access";
import { QuarantineCountType } from "./data-quality.types";

// The data quality panel: counts over all the teams, so team leads and the head of sales read it,
// as they read the cohorts those counts leave out.
@Resolver()
export class DataQualityResolver {
  constructor(
    @Inject(GetQuarantineCountsUseCase)
    private readonly getQuarantineCountsUseCase: GetQuarantineCountsUseCase,
  ) {}

  @Query(() => [QuarantineCountType], {
    description:
      "The records quarantined per source and reason, every reason even at zero, the most quarantined first. Empty before the first sync.",
  })
  @AllowedRoles("team_lead", "head_of_sales")
  quarantineCounts(): Promise<Array<QuarantineCount>> {
    return this.getQuarantineCountsUseCase.execute();
  }
}
