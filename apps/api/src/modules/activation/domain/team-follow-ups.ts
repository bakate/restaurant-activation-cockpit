import type { Persona, Team } from "#src/modules/personas/domain/persona";

import type { CallListEntry } from "./call-list";

// The usage metric of one account manager: their at-risk restaurants, the call list, split into
// those followed up within 7 days and those overdue. The two always add up to the call list.
export type AccountManagerFollowUps = {
  readonly accountManager: Persona;
  readonly atRiskRestaurantCount: number;
  readonly followedUpWithin7DaysCount: number;
  readonly overdueRestaurantCount: number;
};

export type TeamFollowUps = {
  readonly teamLead: Persona;
  readonly accountManagers: ReadonlyArray<AccountManagerFollowUps>;
};

// What the team view counts of a call list entry: whose list it is in, and its overdue badge.
type CountedEntry = Pick<
  CallListEntry,
  "accountManagerId" | "isFollowUpOverdue"
>;

const countBy = <TItem>(
  items: ReadonlyArray<TItem>,
  keyOf: (item: TItem) => string,
): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return counts;
};

const byAccountManager = ({ accountManagerId }: CountedEntry): string =>
  accountManagerId;

// Each account manager's follow-ups, in the order of the roster, one with an empty call list
// included. It counts the call lists' own entries and badges, never decides what overdue means:
// the team view and the call list cannot disagree.
export const summarizeTeamFollowUps = ({
  teams,
  callListEntries,
}: {
  readonly teams: ReadonlyArray<Team>;
  // The call list entries of the teams' account managers.
  readonly callListEntries: ReadonlyArray<CountedEntry>;
}): Array<TeamFollowUps> => {
  const atRiskCounts = countBy(callListEntries, byAccountManager);
  const overdueCounts = countBy(
    callListEntries.filter(({ isFollowUpOverdue }) => isFollowUpOverdue),
    byAccountManager,
  );

  return teams.map(({ teamLead, accountManagers }) => ({
    teamLead,
    accountManagers: accountManagers.map((accountManager) => {
      const atRiskRestaurantCount = atRiskCounts.get(accountManager.id) ?? 0;
      const overdueRestaurantCount = overdueCounts.get(accountManager.id) ?? 0;

      return {
        accountManager,
        atRiskRestaurantCount,
        followedUpWithin7DaysCount:
          atRiskRestaurantCount - overdueRestaurantCount,
        overdueRestaurantCount,
      };
    }),
  }));
};
