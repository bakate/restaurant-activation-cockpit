import { Inject } from "@nestjs/common";
import { Query, Resolver } from "@nestjs/graphql";

import { GetCallListUseCase } from "#src/modules/activation/application/use-cases/get-call-list.use-case";
import { GetDataFreshnessUseCase } from "#src/modules/activation/application/use-cases/get-data-freshness.use-case";
import { GetPortfolioUseCase } from "#src/modules/activation/application/use-cases/get-portfolio.use-case";
import type { Restaurant } from "#src/modules/activation/domain/restaurant";
import type { Persona } from "#src/modules/personas/domain/persona";
import {
  AllowedRoles,
  CurrentPersona,
} from "#src/modules/personas/presentation/graphql/persona-access";
import {
  CallListEntryType,
  DataFreshnessType,
  RestaurantType,
  toCallListEntryType,
  toDataFreshnessType,
} from "./activation.types";

@Resolver()
export class CallListResolver {
  constructor(
    @Inject(GetCallListUseCase)
    private readonly getCallListUseCase: GetCallListUseCase,
    @Inject(GetPortfolioUseCase)
    private readonly getPortfolioUseCase: GetPortfolioUseCase,
    @Inject(GetDataFreshnessUseCase)
    private readonly getDataFreshnessUseCase: GetDataFreshnessUseCase,
  ) {}

  @Query(() => [CallListEntryType], {
    description:
      "The account manager's at-risk restaurants, by activation score then days left in the commitment. Not capped.",
  })
  @AllowedRoles("account_manager")
  async callList(
    @CurrentPersona() persona: Persona,
  ): Promise<Array<CallListEntryType>> {
    const entries = await this.getCallListUseCase.execute({
      accountManagerIds: [persona.id],
    });

    return entries.map(toCallListEntryType);
  }

  @Query(() => [RestaurantType], {
    description:
      "Every live restaurant the account manager owns, activated or not, by name.",
  })
  @AllowedRoles("account_manager")
  portfolio(@CurrentPersona() persona: Persona): Promise<Array<Restaurant>> {
    return this.getPortfolioUseCase.execute({ persona });
  }

  @Query(() => DataFreshnessType, {
    nullable: true,
    description: "The date of the data. Null before the first sync.",
  })
  @AllowedRoles(
    "account_manager",
    "team_lead",
    "head_of_sales",
    "onboarding_team",
  )
  async dataFreshness(): Promise<DataFreshnessType | null> {
    const freshness = await this.getDataFreshnessUseCase.execute();

    return freshness === undefined ? null : toDataFreshnessType(freshness);
  }
}
