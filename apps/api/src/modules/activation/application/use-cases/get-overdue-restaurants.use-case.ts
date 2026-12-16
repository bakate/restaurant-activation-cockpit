import type { CallListEntry } from "#src/modules/activation/domain/call-list";
import {
  findManagedAccountManager,
  type Persona,
} from "#src/modules/personas/domain/persona";

import type { GetCallListUseCase } from "./get-call-list.use-case";

// An expected failure, not an error: the account manager is not in a team the persona manages,
// or is no account manager, which the answer does not tell apart.
export type OverdueRestaurantsResult =
  | {
      readonly kind: "overdue_restaurants";
      readonly accountManager: Persona;
      readonly restaurants: ReadonlyArray<CallListEntry>;
    }
  | {
      readonly kind: "account_manager_not_in_team";
      readonly accountManagerId: string;
    };

// The drill-down of the team view: the overdue restaurants of one account manager, as their own
// call list shows them, in call order.
export class GetOverdueRestaurantsUseCase {
  constructor(
    private readonly dependencies: {
      readonly getCallList: GetCallListUseCase;
    },
  ) {}

  async execute({
    persona,
    accountManagerId,
  }: {
    readonly persona: Persona;
    readonly accountManagerId: string;
  }): Promise<OverdueRestaurantsResult> {
    const accountManager = findManagedAccountManager({
      persona,
      accountManagerId,
    });
    if (accountManager === undefined) {
      return { kind: "account_manager_not_in_team", accountManagerId };
    }

    const callList = await this.dependencies.getCallList.execute({
      accountManagerIds: [accountManagerId],
    });

    return {
      kind: "overdue_restaurants",
      accountManager,
      restaurants: callList.filter(
        ({ isFollowUpOverdue }) => isFollowUpOverdue,
      ),
    };
  }
}
