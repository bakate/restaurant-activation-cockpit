import {
  createUnionType,
  Field,
  Float,
  ID,
  Int,
  ObjectType,
} from "@nestjs/graphql";

import type { OverdueRestaurantsResult } from "#src/modules/activation/application/use-cases/get-overdue-restaurants.use-case";
import type { TeamFollowUps } from "#src/modules/activation/domain/team-follow-ups";
import {
  PersonaType,
  toPersonaType,
} from "#src/modules/personas/presentation/graphql/persona.types";
import { CallListEntryType, toCallListEntryType } from "./activation.types";

@ObjectType("AccountManagerFollowUps", {
  description:
    "The usage metric of one account manager: their call list, split into followed up within 7 days and overdue.",
})
export class AccountManagerFollowUpsType {
  @Field(() => PersonaType)
  accountManager!: PersonaType;

  @Field(() => Int, {
    description:
      "The restaurants of their call list: at risk, not churned, in their commitment.",
  })
  atRiskRestaurantCount!: number;

  @Field(() => Int, {
    description:
      "With a follow-up, reached or not, by anyone, in the last 7 days.",
  })
  followedUpWithin7DaysCount!: number;

  @Field(() => Int, {
    description:
      "With no follow-up in the last 7 days: the overdue badge of the call list.",
  })
  overdueRestaurantCount!: number;
}

@ObjectType("Team", {
  description:
    "A team lead and the follow-ups of each account manager of their team.",
})
export class TeamType {
  @Field(() => PersonaType)
  teamLead!: PersonaType;

  @Field(() => [AccountManagerFollowUpsType])
  accountManagers!: ReadonlyArray<AccountManagerFollowUpsType>;
}

export const toTeamType = ({
  teamLead,
  accountManagers,
}: TeamFollowUps): TeamType => ({
  teamLead: toPersonaType(teamLead),
  accountManagers: accountManagers.map(({ accountManager, ...counts }) => ({
    ...counts,
    accountManager: toPersonaType(accountManager),
  })),
});

@ObjectType("ThresholdValidation", {
  description:
    "The check of ADR 0001: the churn within 6 months of the signature of the cohort's activated and not-activated restaurants.",
})
export class ThresholdValidationType {
  @Field(() => Int)
  activatedCount!: number;

  @Field(() => Int)
  activatedChurnedCount!: number;

  @Field(() => Float, {
    nullable: true,
    description:
      "Between 0 and 1. Null when no restaurant of the cohort is activated.",
  })
  activatedChurnRate!: number | null;

  @Field(() => Int)
  notActivatedCount!: number;

  @Field(() => Int)
  notActivatedChurnedCount!: number;

  @Field(() => Float, {
    nullable: true,
    description:
      "Between 0 and 1. Null when every restaurant of the cohort is activated.",
  })
  notActivatedChurnRate!: number | null;

  @Field(() => Float, {
    nullable: true,
    description: "Not-activated churn rate minus activated churn rate.",
  })
  churnRateGap!: number | null;

  @Field(() => Boolean, {
    description:
      "Every activation is final and the 6 months of each restaurant have passed.",
  })
  isFinal!: boolean;
}

@ObjectType("Cohort", {
  description:
    "The restaurants that went live in one calendar month, over all the teams.",
})
export class CohortType {
  @Field(() => String, { description: "The first day of the month." })
  cohortMonth!: string;

  @Field(() => Int)
  liveRestaurantCount!: number;

  @Field(() => Int)
  activatedCount!: number;

  @Field(() => Float, {
    description:
      "The activation rate at day 37, between 0 and 1: the north star.",
  })
  activationRate!: number;

  @Field(() => Int)
  churnedCount!: number;

  @Field(() => Boolean, {
    description:
      "A restaurant of the cohort is before day 37: the rate can still change.",
  })
  isProvisional!: boolean;

  @Field(() => ThresholdValidationType)
  thresholdValidation!: ThresholdValidationType;
}

@ObjectType("OverdueRestaurants", {
  description: "The overdue restaurants of one account manager, in call order.",
})
export class OverdueRestaurantsType {
  @Field(() => PersonaType)
  accountManager!: PersonaType;

  @Field(() => [CallListEntryType])
  restaurants!: ReadonlyArray<CallListEntryType>;
}

@ObjectType("AccountManagerNotInTeam", {
  description:
    "The id names no account manager of a team the persona manages: nothing is shown.",
})
export class AccountManagerNotInTeamType {
  @Field(() => ID)
  accountManagerId!: string;
}

// The use case's result as GraphQL reads it: its kind stays beside the fields, out of the schema.
export type OverdueRestaurantsResultGraph =
  | (OverdueRestaurantsType & { readonly kind: "overdue_restaurants" })
  | (AccountManagerNotInTeamType & {
      readonly kind: "account_manager_not_in_team";
    });

const overdueRestaurantsResultTypeByKind = {
  overdue_restaurants: OverdueRestaurantsType,
  account_manager_not_in_team: AccountManagerNotInTeamType,
} as const satisfies Record<
  OverdueRestaurantsResult["kind"],
  typeof OverdueRestaurantsType | typeof AccountManagerNotInTeamType
>;

export const toOverdueRestaurantsResultGraph = (
  result: OverdueRestaurantsResult,
): OverdueRestaurantsResultGraph =>
  result.kind === "overdue_restaurants"
    ? {
        kind: result.kind,
        accountManager: toPersonaType(result.accountManager),
        restaurants: result.restaurants.map(toCallListEntryType),
      }
    : result;

export const OverdueRestaurantsResultUnion = createUnionType({
  name: "OverdueRestaurantsResult",
  description:
    "The overdue restaurants of the account manager, or why none is shown.",
  types: () => [OverdueRestaurantsType, AccountManagerNotInTeamType] as const,
  resolveType: (result: OverdueRestaurantsResultGraph) =>
    overdueRestaurantsResultTypeByKind[result.kind],
});
