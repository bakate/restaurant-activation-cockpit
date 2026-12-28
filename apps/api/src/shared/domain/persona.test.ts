import { describe, expect, it } from "vitest";

import {
  findManagedAccountManager,
  findPersona,
  type Persona,
  personas,
  teamsVisibleTo,
} from "./persona";

const personaOf = (id: string): Persona => {
  const persona = findPersona(id);
  if (persona === undefined) {
    throw new Error(`No persona ${id}.`);
  }

  return persona;
};

const teamLeadIdsSeenBy = (personaId: string): Array<string> =>
  teamsVisibleTo(personaOf(personaId)).map(({ teamLead }) => teamLead.id);

describe("Teams", () => {
  it("Given the roster, when the teams are read, then every account manager is in exactly one team", () => {
    const accountManagerIds = personas
      .filter(({ role }) => role === "account_manager")
      .map(({ id }) => id);
    const teamMemberIds = teamsVisibleTo(personaOf("head-of-sales")).flatMap(
      ({ accountManagers }) => accountManagers.map(({ id }) => id),
    );

    expect(teamMemberIds.toSorted()).toEqual(accountManagerIds.toSorted());
  });

  it("Given a team lead, when they look for their teams, then they see their own team only", () => {
    expect(teamLeadIdsSeenBy("team-lead-02")).toEqual(["team-lead-02"]);
  });

  it("Given the head of sales, when they look for their teams, then they see both teams", () => {
    expect(teamLeadIdsSeenBy("head-of-sales")).toEqual([
      "team-lead-01",
      "team-lead-02",
    ]);
  });

  it.each(["account-manager-01", "onboarding-team-01"])(
    "Given the persona %s, when they look for their teams, then they manage none",
    (personaId) => {
      expect(teamLeadIdsSeenBy(personaId)).toEqual([]);
    },
  );

  it.each([
    {
      personaId: "team-lead-01",
      accountManagerId: "account-manager-06",
      expected: "account-manager-06",
    },
    {
      personaId: "team-lead-01",
      accountManagerId: "account-manager-07",
      expected: undefined,
    },
    {
      personaId: "head-of-sales",
      accountManagerId: "account-manager-07",
      expected: "account-manager-07",
    },
    {
      personaId: "head-of-sales",
      accountManagerId: "team-lead-01",
      expected: undefined,
    },
  ])(
    "Given $personaId, when they open $accountManagerId, then the account manager found is $expected",
    ({ personaId, accountManagerId, expected }) => {
      expect(
        findManagedAccountManager({
          persona: personaOf(personaId),
          accountManagerId,
        })?.id,
      ).toBe(expected);
    },
  );
});
