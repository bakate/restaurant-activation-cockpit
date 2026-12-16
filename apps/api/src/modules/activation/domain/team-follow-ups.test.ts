import { describe, expect, it } from "vitest";

import { findPersona, teams } from "#src/modules/personas/domain/persona";

import { summarizeTeamFollowUps } from "./team-follow-ups";

const camille = "account-manager-01";
const hugo = "account-manager-02";
const ines = "account-manager-07";

const firstTeam = teams.slice(0, 1);

const followUpsOf = (
  accountManagerId: string,
  summary: ReturnType<typeof summarizeTeamFollowUps>,
) =>
  summary
    .flatMap(({ accountManagers }) => accountManagers)
    .find(({ accountManager }) => accountManager.id === accountManagerId);

describe("Team follow-ups", () => {
  it("Given a call list with one restaurant followed up and two overdue, when the team is summarized, then they count as such, adding up to the at-risk restaurants", () => {
    const summary = summarizeTeamFollowUps({
      teams: firstTeam,
      callListEntries: [
        { accountManagerId: camille, isFollowUpOverdue: false },
        { accountManagerId: camille, isFollowUpOverdue: true },
        { accountManagerId: camille, isFollowUpOverdue: true },
      ],
    });

    expect(followUpsOf(camille, summary)).toEqual({
      accountManager: findPersona(camille),
      atRiskRestaurantCount: 3,
      followedUpWithin7DaysCount: 1,
      overdueRestaurantCount: 2,
    });
  });

  it("Given an account manager with nothing to call, when the team is summarized, then they still show, at zero", () => {
    const summary = summarizeTeamFollowUps({
      teams: firstTeam,
      callListEntries: [],
    });

    expect(summary[0]?.accountManagers).toHaveLength(6);
    expect(followUpsOf(hugo, summary)).toMatchObject({
      atRiskRestaurantCount: 0,
      followedUpWithin7DaysCount: 0,
      overdueRestaurantCount: 0,
    });
  });

  it("Given an entry of an account manager of another team, when a team is summarized, then it counts for nobody in it", () => {
    const summary = summarizeTeamFollowUps({
      teams: firstTeam,
      callListEntries: [{ accountManagerId: ines, isFollowUpOverdue: true }],
    });

    expect(followUpsOf(ines, summary)).toBeUndefined();
    expect(
      summary[0]?.accountManagers.every(
        ({ overdueRestaurantCount }) => overdueRestaurantCount === 0,
      ),
    ).toBe(true);
  });
});
