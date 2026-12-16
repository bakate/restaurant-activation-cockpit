import { Inject } from "@nestjs/common";
import { Args, ID, Query, Resolver } from "@nestjs/graphql";

import { GetCohortsUseCase } from "#src/modules/activation/application/use-cases/get-cohorts.use-case";
import { GetOverdueRestaurantsUseCase } from "#src/modules/activation/application/use-cases/get-overdue-restaurants.use-case";
import { GetTeamFollowUpsUseCase } from "#src/modules/activation/application/use-cases/get-team-follow-ups.use-case";
import type { Cohort } from "#src/modules/activation/domain/cohort";
import type { Persona } from "#src/modules/personas/domain/persona";
import {
  AllowedRoles,
  CurrentPersona,
} from "#src/modules/personas/presentation/graphql/persona-access";
import {
  CohortType,
  type OverdueRestaurantsResultGraph,
  OverdueRestaurantsResultUnion,
  TeamType,
  toOverdueRestaurantsResultGraph,
  toTeamType,
} from "./team-view.types";

// The team view: what team leads and the head of sales read. An account manager reads their own
// call list, never their colleagues' counts.
@Resolver()
export class TeamViewResolver {
  constructor(
    @Inject(GetTeamFollowUpsUseCase)
    private readonly getTeamFollowUpsUseCase: GetTeamFollowUpsUseCase,
    @Inject(GetOverdueRestaurantsUseCase)
    private readonly getOverdueRestaurantsUseCase: GetOverdueRestaurantsUseCase,
    @Inject(GetCohortsUseCase)
    private readonly getCohortsUseCase: GetCohortsUseCase,
  ) {}

  @Query(() => [TeamType], {
    description:
      "The teams the persona manages, each account manager with their at-risk restaurants followed up within 7 days and overdue. A team lead reads their team; the head of sales, both.",
  })
  @AllowedRoles("team_lead", "head_of_sales")
  async teams(@CurrentPersona() persona: Persona): Promise<Array<TeamType>> {
    const teams = await this.getTeamFollowUpsUseCase.execute({ persona });

    return teams.map(toTeamType);
  }

  @Query(() => OverdueRestaurantsResultUnion, {
    description:
      "The overdue restaurants of an account manager of a team the persona manages, in call order.",
  })
  @AllowedRoles("team_lead", "head_of_sales")
  async overdueRestaurants(
    @CurrentPersona() persona: Persona,
    @Args("accountManagerId", { type: () => ID }) accountManagerId: string,
  ): Promise<OverdueRestaurantsResultGraph> {
    const result = await this.getOverdueRestaurantsUseCase.execute({
      persona,
      accountManagerId,
    });

    return toOverdueRestaurantsResultGraph(result);
  }

  @Query(() => [CohortType], {
    description:
      "Every monthly cohort going live, the latest first, with its activation rate at day 37 and its threshold validation.",
  })
  @AllowedRoles("team_lead", "head_of_sales")
  cohorts(): Promise<Array<Cohort>> {
    return this.getCohortsUseCase.execute();
  }
}
