import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { followUpsTable } from "#src/modules/activation/infrastructure/persistence/follow-ups.table";
import {
  activationScoreReasonCatalogTable,
  callListCandidatesTable,
  cohortActivationsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  thresholdValidationsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import * as schema from "#src/shared/infrastructure/database/schema";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

// DATABASE_URL is the test database here (vitest.e2e.config.ts). The scenarios seed the cockpit
// schema as a sync would leave it, and the follow-ups as the cockpit would have recorded them.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

// Camille and Hugo are in Claire Dubois's team; Inès Fontaine is in Mehdi Saïdi's.
const camille = "account-manager-01";
const hugo = "account-manager-02";
const ines = "account-manager-07";
const claire = "team-lead-01";
const mehdi = "team-lead-02";
const headOfSales = "head-of-sales";
const onboardingTeam = "onboarding-team-01";

// The system under test's clock: 2027-03-02T06:00:00Z.
const sixDaysAgo = "2027-02-24T07:00:00Z";
const eightDaysAgo = "2027-02-22T06:00:00Z";

type SeededCandidate = {
  readonly id: string;
  readonly name: string;
  readonly accountManagerId: string;
  readonly daysLeftInCommitment?: number;
  // When someone last followed it up; never when left out.
  readonly followedUpAt?: string;
};

// A call list candidate with no reason of dbt: its score is the "no follow-up yet" reason only.
const seedCandidates = async (
  candidates: ReadonlyArray<SeededCandidate>,
): Promise<void> => {
  await database.insert(activationScoreReasonCatalogTable).values({
    reason: "no_follow_up_yet",
    weight: 10,
    action: "Call the restaurant: nobody has followed it up yet",
    computedBy: "api",
  });
  for (const {
    id,
    name,
    accountManagerId,
    daysLeftInCommitment = 20,
    followedUpAt,
  } of candidates) {
    await database.insert(restaurantActivationsTable).values({
      restaurantId: id,
      crmAccountId: `CRM-${id}`,
      accountManagerId,
      restaurantName: name,
      city: "Lyon",
      postalCode: "69001",
      signedOn: "2026-12-20",
      wentLiveOn: "2027-01-05",
      cohortMonth: "2027-01-01",
      daysSinceLive: 55,
      seatedBookingCount: 3,
      activationState: "not_activated",
      isActivationProvisional: false,
      churnedOn: null,
      isChurned: false,
    });
    await database.insert(similarRestaurantsTable).values({
      restaurantId: id,
      area: "Lyon 1er",
      similarRestaurantCount: 0,
      hasEnoughSimilarRestaurants: false,
      medianPhotoCount: null,
      medianWeekendSlotCount: null,
      medianSeatedBookingCount: null,
    });
    await database.insert(callListCandidatesTable).values({
      restaurantId: id,
      accountManagerId,
      restaurantName: name,
      area: "Lyon 1er",
      wentLiveOn: "2027-01-05",
      daysSinceLive: 55,
      activationState: "not_activated",
      isActivationProvisional: false,
      activationScore: 0,
      reasonCount: 0,
      commitmentEndsOn: "2027-03-20",
      daysLeftInCommitment,
    });
    if (followedUpAt !== undefined) {
      await database.insert(followUpsTable).values({
        restaurantId: id,
        accountManagerId,
        type: "call",
        outcome: "not_reached",
        note: "",
        followedUpAt,
      });
    }
  }
};

// Camille: one followed up 6 days ago, one 8 days ago, one never. Inès: one followed up today.
const seedTeams = () =>
  seedCandidates([
    {
      id: "BO-C1",
      name: "Le Comptoir",
      accountManagerId: camille,
      followedUpAt: sixDaysAgo,
    },
    {
      id: "BO-C2",
      name: "La Table",
      accountManagerId: camille,
      daysLeftInCommitment: 40,
      followedUpAt: eightDaysAgo,
    },
    {
      id: "BO-C3",
      name: "Chez Paul",
      accountManagerId: camille,
      daysLeftInCommitment: 10,
    },
    {
      id: "BO-I1",
      name: "L'Autre Rive",
      accountManagerId: ines,
      followedUpAt: "2027-03-02T05:00:00Z",
    },
  ]);

const teamsQuery = `
  query Teams {
    teams {
      teamLead { id name }
      accountManagers {
        accountManager { id name }
        atRiskRestaurantCount
        followedUpWithin7DaysCount
        overdueRestaurantCount
      }
    }
  }
`;

const overdueRestaurantsQuery = `
  query OverdueRestaurants($accountManagerId: ID!) {
    overdueRestaurants(accountManagerId: $accountManagerId) {
      __typename
      ... on OverdueRestaurants {
        accountManager { name }
        restaurants { restaurant { id } isFollowUpOverdue }
      }
      ... on AccountManagerNotInTeam { accountManagerId }
    }
  }
`;

const cohortsQuery = `
  query Cohorts {
    cohorts {
      cohortMonth liveRestaurantCount activatedCount activationRate isProvisional
      thresholdValidation {
        activatedCount activatedChurnedCount activatedChurnRate
        notActivatedCount notActivatedChurnedCount notActivatedChurnRate
        churnRateGap isFinal
      }
    }
  }
`;

let system: SystemUnderTest;

beforeEach(async () => {
  system = await createSystemUnderTest();
  await pool.query(`
    TRUNCATE cockpit.restaurant_activations, cockpit.call_list_candidates,
      cockpit.activation_score_reasons, cockpit.similar_restaurants, cockpit.syncs,
      cockpit.activation_score_reason_catalog, cockpit.follow_ups,
      cockpit.cohort_activations, cockpit.threshold_validations
  `);
});

afterEach(async () => {
  await system.close();
});

afterAll(async () => {
  await pool.end();
});

const teamsOf = async (persona: string) => {
  const { body } = await system.queryGraphQL({ query: teamsQuery, persona });
  expect(body.errors).toBeUndefined();

  return body.data.teams;
};

const overdueRestaurantsOf = async ({
  persona,
  accountManagerId,
}: {
  readonly persona: string;
  readonly accountManagerId: string;
}) => {
  const { body } = await system.queryGraphQL({
    query: overdueRestaurantsQuery,
    variables: { accountManagerId },
    persona,
  });
  expect(body.errors).toBeUndefined();

  return body.data.overdueRestaurants;
};

describe("Team follow-ups", () => {
  it("Given a team lead, when they read their teams, then they see their own team, every account manager in it", async () => {
    await seedTeams();

    const teams = await teamsOf(claire);

    expect(teams).toHaveLength(1);
    expect(teams[0].teamLead).toEqual({ id: claire, name: "Claire Dubois" });
    expect(
      teams[0].accountManagers.map(
        ({ accountManager }: { accountManager: { id: string } }) =>
          accountManager.id,
      ),
    ).toEqual([
      camille,
      hugo,
      "account-manager-03",
      "account-manager-04",
      "account-manager-05",
      "account-manager-06",
    ]);
  });

  it("Given at-risk restaurants followed up 6 days ago, 8 days ago and never, when the team lead reads their team, then one is followed up within 7 days and two are overdue", async () => {
    await seedTeams();

    const [team] = await teamsOf(claire);

    expect(team.accountManagers[0]).toEqual({
      accountManager: { id: camille, name: "Camille Laurent" },
      atRiskRestaurantCount: 3,
      followedUpWithin7DaysCount: 1,
      overdueRestaurantCount: 2,
    });
    expect(team.accountManagers[1]).toMatchObject({
      atRiskRestaurantCount: 0,
      overdueRestaurantCount: 0,
    });
  });

  it("Given the head of sales, when they read their teams, then they see both teams, each with its own counts", async () => {
    await seedTeams();

    const teams = await teamsOf(headOfSales);

    expect(
      teams.map(({ teamLead }: { teamLead: { id: string } }) => teamLead.id),
    ).toEqual([claire, mehdi]);
    expect(teams[1].accountManagers[0]).toEqual({
      accountManager: { id: ines, name: "Inès Fontaine" },
      atRiskRestaurantCount: 1,
      followedUpWithin7DaysCount: 1,
      overdueRestaurantCount: 0,
    });
  });

  it("Given an overdue restaurant, when its account manager records a follow-up, then the team lead sees it followed up within 7 days at once", async () => {
    await seedTeams();

    await system.queryGraphQL({
      query: `mutation($input: RecordFollowUpInput!) { recordFollowUp(input: $input) { __typename } }`,
      variables: {
        input: {
          restaurantId: "BO-C3",
          type: "EMAIL",
          outcome: "NOT_REACHED",
          note: "",
        },
      },
      persona: camille,
    });
    const [team] = await teamsOf(claire);

    expect(team.accountManagers[0]).toMatchObject({
      followedUpWithin7DaysCount: 2,
      overdueRestaurantCount: 1,
    });
  });
});

describe("Overdue restaurants of an account manager", () => {
  it("Given an account manager of their team, when the team lead opens their overdue restaurants, then they see those of their call list with the overdue badge, in call order", async () => {
    await seedTeams();

    const overdueRestaurants = await overdueRestaurantsOf({
      persona: claire,
      accountManagerId: camille,
    });

    expect(overdueRestaurants).toEqual({
      __typename: "OverdueRestaurants",
      accountManager: { name: "Camille Laurent" },
      restaurants: [
        { restaurant: { id: "BO-C3" }, isFollowUpOverdue: true },
        { restaurant: { id: "BO-C2" }, isFollowUpOverdue: true },
      ],
    });
  });

  it("Given every account manager of the team, when the team lead opens each one's overdue restaurants, then they find as many as their card counts", async () => {
    await seedTeams();

    const [team] = await teamsOf(claire);
    for (const {
      accountManager,
      overdueRestaurantCount,
    } of team.accountManagers) {
      const { restaurants } = await overdueRestaurantsOf({
        persona: claire,
        accountManagerId: accountManager.id,
      });

      expect(restaurants).toHaveLength(overdueRestaurantCount);
    }
  });

  it("Given an account manager of the other team, when a team lead opens their overdue restaurants, then nothing is shown", async () => {
    await seedTeams();

    expect(
      await overdueRestaurantsOf({ persona: mehdi, accountManagerId: camille }),
    ).toEqual({
      __typename: "AccountManagerNotInTeam",
      accountManagerId: camille,
    });
  });

  it("Given an account manager of either team, when the head of sales opens their overdue restaurants, then they see them", async () => {
    await seedTeams();

    const overdueRestaurants = await overdueRestaurantsOf({
      persona: headOfSales,
      accountManagerId: camille,
    });

    expect(overdueRestaurants.__typename).toBe("OverdueRestaurants");
    expect(overdueRestaurants.restaurants).toHaveLength(2);
  });

  it("Given an id that names no account manager, when the head of sales opens it, then nothing is shown", async () => {
    expect(
      await overdueRestaurantsOf({
        persona: headOfSales,
        accountManagerId: claire,
      }),
    ).toEqual({
      __typename: "AccountManagerNotInTeam",
      accountManagerId: claire,
    });
  });
});

describe("Cohorts", () => {
  const seedCohorts = async () => {
    await database.insert(cohortActivationsTable).values([
      {
        cohortMonth: "2026-08-01",
        liveRestaurantCount: 200,
        activatedCount: 130,
        activationRate: "0.6500",
        churnedCount: 40,
        isProvisional: false,
      },
      {
        cohortMonth: "2027-02-01",
        liveRestaurantCount: 180,
        activatedCount: 90,
        activationRate: "0.5000",
        churnedCount: 2,
        isProvisional: true,
      },
    ]);
    await database.insert(thresholdValidationsTable).values([
      {
        cohortMonth: "2026-08-01",
        activatedCount: 130,
        activatedChurnedCount: 13,
        activatedChurnRate: "0.1000",
        notActivatedCount: 70,
        notActivatedChurnedCount: 25,
        notActivatedChurnRate: "0.3571",
        churnRateGap: "0.2571",
        isFinal: true,
      },
      {
        cohortMonth: "2027-02-01",
        activatedCount: 0,
        activatedChurnedCount: 0,
        activatedChurnRate: null,
        notActivatedCount: 180,
        notActivatedChurnedCount: 2,
        notActivatedChurnRate: "0.0111",
        churnRateGap: null,
        isFinal: false,
      },
    ]);
  };

  it("Given a finished cohort and the current one, when a team lead reads the cohorts, then the latest comes first, marked provisional, each with its threshold validation", async () => {
    await seedCohorts();

    const { body } = await system.queryGraphQL({
      query: cohortsQuery,
      persona: claire,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.cohorts).toEqual([
      {
        cohortMonth: "2027-02-01",
        liveRestaurantCount: 180,
        activatedCount: 90,
        activationRate: 0.5,
        isProvisional: true,
        thresholdValidation: {
          activatedCount: 0,
          activatedChurnedCount: 0,
          activatedChurnRate: null,
          notActivatedCount: 180,
          notActivatedChurnedCount: 2,
          notActivatedChurnRate: 0.0111,
          churnRateGap: null,
          isFinal: false,
        },
      },
      {
        cohortMonth: "2026-08-01",
        liveRestaurantCount: 200,
        activatedCount: 130,
        activationRate: 0.65,
        isProvisional: false,
        thresholdValidation: {
          activatedCount: 130,
          activatedChurnedCount: 13,
          activatedChurnRate: 0.1,
          notActivatedCount: 70,
          notActivatedChurnedCount: 25,
          notActivatedChurnRate: 0.3571,
          churnRateGap: 0.2571,
          isFinal: true,
        },
      },
    ]);
  });
});

describe("Who reads the team view", () => {
  it.each([
    ["an account manager", camille],
    ["the onboarding team", onboardingTeam],
  ])(
    "Given %s, when they read the team view, then each of its queries is forbidden",
    async (_, persona) => {
      await seedTeams();

      for (const request of [
        { query: teamsQuery },
        {
          query: overdueRestaurantsQuery,
          variables: { accountManagerId: persona },
        },
        { query: cohortsQuery },
      ]) {
        const { body } = await system.queryGraphQL({ ...request, persona });

        expect(body.data).toBeNull();
        expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
      }
    },
  );

  it("Given no persona, when the team view is read, then it is refused as unauthenticated", async () => {
    const { body } = await system.queryGraphQL({ query: teamsQuery });

    expect(body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
  });

  it("Given the head of sales, when they read their teams, then the database is queried as often as for one team", async () => {
    await seedTeams();

    const queriesForOneTeam = await system.countDatabaseQueries(() =>
      system.queryGraphQL({ query: teamsQuery, persona: claire }),
    );
    const queriesForBothTeams = await system.countDatabaseQueries(() =>
      system.queryGraphQL({ query: teamsQuery, persona: headOfSales }),
    );

    expect(queriesForBothTeams).toBe(queriesForOneTeam);
  });
});
