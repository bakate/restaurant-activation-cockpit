import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { blockedRestaurantsTable } from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import * as schema from "#src/shared/infrastructure/database/schema";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

// DATABASE_URL is the test database here (vitest.e2e.config.ts). The API reads the cockpit
// schema only: the scenarios seed it as a sync would leave it. dbt applies the 14-day rule
// (dbt/models/marts/blocked_restaurants.sql, and its unit test for the day before): a sync holds a
// restaurant from the 14th day after its signature, and no longer once it is live.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

const onboardingTeam = "onboarding-team-01";
const camille = "account-manager-01";
const claire = "team-lead-01";
const headOfSales = "head-of-sales";

type SeededBlockedRestaurant = {
  readonly id: string;
  readonly name: string;
  readonly daysSinceSignature: number;
  readonly isMenuMissing?: boolean;
  readonly isBankDetailsMissing?: boolean;
  readonly isPhotosMissing?: boolean;
};

// The data is of 2027-03-01: a restaurant signed 14 days before is blocked from that day.
const seedBlockedRestaurants = async (
  restaurants: ReadonlyArray<SeededBlockedRestaurant>,
): Promise<void> => {
  for (const {
    id,
    name,
    daysSinceSignature,
    isMenuMissing = false,
    isBankDetailsMissing = false,
    isPhotosMissing = false,
  } of restaurants) {
    await database.insert(blockedRestaurantsTable).values({
      restaurantId: id,
      restaurantName: name,
      city: "Nantes",
      signedOn: Temporal.PlainDate.from("2027-03-01")
        .subtract({ days: daysSinceSignature })
        .toString(),
      daysSinceSignature,
      isMenuMissing,
      isBankDetailsMissing,
      isPhotosMissing,
    });
  }
};

const blockedRestaurantsQuery = `
  query BlockedRestaurants {
    blockedRestaurants { id name city signedOn daysSinceSignature missingItems }
  }
`;

const readBlockedRestaurants = (persona: string = onboardingTeam) =>
  system.queryGraphQL({ query: blockedRestaurantsQuery, persona });

let system: SystemUnderTest;

beforeEach(async () => {
  system = await createSystemUnderTest();
  await pool.query("TRUNCATE cockpit.blocked_restaurants");
});

afterEach(async () => {
  await system.close();
});

afterAll(async () => {
  await pool.end();
});

describe("Blocked restaurants", () => {
  it("Given restaurants not live 14, 40 and 20 days after their signature, when the onboarding team reads the blocked restaurants, then they see the oldest first, each with its days since signature and what it misses", async () => {
    await seedBlockedRestaurants([
      {
        id: "BO-14",
        name: "Le Comptoir",
        daysSinceSignature: 14,
        isBankDetailsMissing: true,
      },
      {
        id: "BO-40",
        name: "La Table",
        daysSinceSignature: 40,
        isMenuMissing: true,
        isBankDetailsMissing: true,
        isPhotosMissing: true,
      },
      {
        id: "BO-20",
        name: "Chez Paul",
        daysSinceSignature: 20,
        isPhotosMissing: true,
      },
    ]);

    const { body } = await readBlockedRestaurants();

    expect(body.errors).toBeUndefined();
    expect(body.data.blockedRestaurants).toEqual([
      {
        id: "BO-40",
        name: "La Table",
        city: "Nantes",
        signedOn: "2027-01-20",
        daysSinceSignature: 40,
        missingItems: ["MENU", "BANK_DETAILS", "PHOTOS"],
      },
      {
        id: "BO-20",
        name: "Chez Paul",
        city: "Nantes",
        signedOn: "2027-02-09",
        daysSinceSignature: 20,
        missingItems: ["PHOTOS"],
      },
      {
        id: "BO-14",
        name: "Le Comptoir",
        city: "Nantes",
        signedOn: "2027-02-15",
        daysSinceSignature: 14,
        missingItems: ["BANK_DETAILS"],
      },
    ]);
  });

  it("Given a blocked restaurant whose profile misses nothing, when the onboarding team reads the blocked restaurants, then it is listed with no missing item", async () => {
    await seedBlockedRestaurants([
      { id: "BO-1", name: "Le Comptoir", daysSinceSignature: 15 },
    ]);

    const { body } = await readBlockedRestaurants();

    expect(body.data.blockedRestaurants).toEqual([
      expect.objectContaining({ id: "BO-1", missingItems: [] }),
    ]);
  });

  it("Given a restaurant signed 14 days ago and not live, when it goes live by the next sync, then it leaves the blocked restaurants", async () => {
    await seedBlockedRestaurants([
      { id: "BO-1", name: "Le Comptoir", daysSinceSignature: 14 },
      { id: "BO-2", name: "La Table", daysSinceSignature: 30 },
    ]);
    const before = await readBlockedRestaurants();

    // The next sync: BO-1 went live, so the mart no longer holds it.
    await database
      .delete(blockedRestaurantsTable)
      .where(eq(blockedRestaurantsTable.restaurantId, "BO-1"));
    const after = await readBlockedRestaurants();

    expect(
      before.body.data.blockedRestaurants.map(({ id }: { id: string }) => id),
    ).toEqual(["BO-2", "BO-1"]);
    expect(
      after.body.data.blockedRestaurants.map(({ id }: { id: string }) => id),
    ).toEqual(["BO-2"]);
  });

  it("Given no blocked restaurant, when the onboarding team reads the blocked restaurants, then the list is empty", async () => {
    const { body } = await readBlockedRestaurants();

    expect(body.data.blockedRestaurants).toEqual([]);
  });
});

describe("Who reads the blocked restaurants", () => {
  it.each([
    ["an account manager", camille],
    ["a team lead", claire],
    ["the head of sales", headOfSales],
  ])(
    "Given %s, when they read the blocked restaurants, then it is forbidden",
    async (_, persona) => {
      await seedBlockedRestaurants([
        { id: "BO-1", name: "Le Comptoir", daysSinceSignature: 15 },
      ]);

      const { body } = await readBlockedRestaurants(persona);

      expect(body.data).toBeNull();
      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );

  it("Given no persona, when the blocked restaurants are read, then it is refused as unauthenticated", async () => {
    const { body } = await system.queryGraphQL({
      query: blockedRestaurantsQuery,
    });

    expect(body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
  });

  it("Given the onboarding team, when it calls a mutation, then it is forbidden: the view offers no action", async () => {
    await seedBlockedRestaurants([
      { id: "BO-1", name: "Le Comptoir", daysSinceSignature: 15 },
    ]);

    const { body } = await system.queryGraphQL({
      query: `mutation($input: RecordFollowUpInput!) {
        recordFollowUp(input: $input) { __typename }
      }`,
      variables: {
        input: {
          restaurantId: "BO-1",
          type: "CALL",
          outcome: "NOT_REACHED",
          note: "",
        },
      },
      persona: onboardingTeam,
    });

    expect(body.data).toBeNull();
    expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
  });
});
