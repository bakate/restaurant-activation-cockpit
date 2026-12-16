import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  callListCandidatesTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  syncsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import * as schema from "#src/shared/infrastructure/database/schema";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

// DATABASE_URL is the test database here (vitest.e2e.config.ts). The API reads the cockpit
// schema only: the scenarios seed it as a sync would leave it.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

const camille = "account-manager-01";
const hugo = "account-manager-02";
const teamLead = "team-lead-01";
const onboardingTeam = "onboarding-team-01";

// The system under test's clock: 2027-03-02T06:00:00Z.
const lastNight = "2027-03-01T20:30:00Z";

type SeededReason = {
  readonly code: string;
  readonly weight: number;
  readonly action?: string;
  // The mart's facts for the reason; its usual ones when left out.
  readonly facts?: Record<string, number>;
};

// The facts the mart writes for each reason; a reason the API does not know has its own.
const seededFactsByCode: Readonly<Record<string, Record<string, number>>> = {
  booking_pace_below_trajectory: {
    seated_booking_count: 3,
    expected_seated_booking_count: 10.0,
    days_since_live: 55,
    days_left_in_window: 0,
    seated_bookings_needed: 7,
    activation_seated_booking_threshold: 10,
    activation_window_days: 30,
  },
  no_weekend_slots_open: { weekend_slot_count: 0 },
  no_menu: { dish_count: 0 },
  provisional_activation_lost: {
    seated_booking_count: 8,
    late_no_show_count: 3,
    activation_seated_booking_threshold: 10,
  },
  no_photos: { photo_count: 0 },
};

type SeededRestaurant = {
  readonly id: string;
  readonly name: string;
  readonly accountManagerId: string;
  readonly activationState?: "activated" | "not_activated";
  // Its score is the sum of the weights of its reasons, as the mart computes it.
  readonly candidate?: {
    readonly daysLeftInCommitment: number;
    readonly reasons: ReadonlyArray<SeededReason>;
  };
  // The activated restaurants of its area: no median under 5, as the mart gives them.
  readonly similar?: {
    readonly count: number;
    readonly medians?: {
      readonly photoCount: number;
      readonly weekendSlotCount: number;
      readonly seatedBookingCount: number;
    };
  };
};

const seedRestaurants = async (
  restaurants: ReadonlyArray<SeededRestaurant>,
  { noFollowUpYetWeight = 10 }: { readonly noFollowUpYetWeight?: number } = {},
): Promise<void> => {
  await seedNoFollowUpYetWeight(noFollowUpYetWeight);
  for (const {
    id,
    name,
    accountManagerId,
    activationState = "not_activated",
    candidate,
    similar = { count: 0 },
  } of restaurants) {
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
      seatedBookingCount: activationState === "activated" ? 14 : 3,
      activationState,
      isActivationProvisional: false,
      churnedOn: null,
      isChurned: false,
    });
    // Like the mart, a row for every live restaurant.
    await database.insert(similarRestaurantsTable).values({
      restaurantId: id,
      area: "Lyon 1er",
      similarRestaurantCount: similar.count,
      hasEnoughSimilarRestaurants: similar.medians !== undefined,
      medianPhotoCount: similar.medians?.photoCount ?? null,
      medianWeekendSlotCount: similar.medians?.weekendSlotCount ?? null,
      medianSeatedBookingCount: similar.medians?.seatedBookingCount ?? null,
    });

    if (candidate !== undefined) {
      await database.insert(callListCandidatesTable).values({
        restaurantId: id,
        accountManagerId,
        restaurantName: name,
        area: "Lyon 1er",
        wentLiveOn: "2027-01-05",
        daysSinceLive: 55,
        activationState,
        isActivationProvisional: false,
        activationScore: candidate.reasons.reduce(
          (sum, { weight }) => sum + weight,
          0,
        ),
        reasonCount: candidate.reasons.length,
        commitmentEndsOn: "2027-03-20",
        daysLeftInCommitment: candidate.daysLeftInCommitment,
      });
      for (const {
        code,
        weight,
        action = `Fix ${code}`,
        facts = seededFactsByCode[code] ?? { anything: 1 },
      } of candidate.reasons) {
        await database.insert(activationScoreReasonsTable).values({
          restaurantId: id,
          reason: code,
          weight,
          explanation: `${code} explained`,
          action,
          facts,
        });
      }
    }
  }
};

const pace = { code: "booking_pace_below_trajectory", weight: 40 };
const noMenu = { code: "no_menu", weight: 15 };
const noPhotos = { code: "no_photos", weight: 15 };
const noWeekendSlots = { code: "no_weekend_slots_open", weight: 20 };

// The reason catalog as the sync copies it: the weight of "no follow-up yet" comes from the
// settings file through it.
const seedNoFollowUpYetWeight = (weight: number) =>
  database.insert(activationScoreReasonCatalogTable).values({
    reason: "no_follow_up_yet",
    weight,
    action: "Call the restaurant: nobody has followed it up yet",
    computedBy: "api",
  });

const seedLastSync = (syncedAt: string) =>
  database.insert(syncsTable).values({
    syncedAt,
    asOfDay: "2027-03-01",
    restaurantCount: 5,
    cohortCount: 3,
    changedRowCount: 12,
  });

// Camille owns three at-risk restaurants and an activated one; Hugo owns one at-risk restaurant.
const seedPortfolios = async (): Promise<void> => {
  await seedRestaurants([
    {
      id: "BO-C1",
      name: "Le Comptoir",
      accountManagerId: camille,
      candidate: { daysLeftInCommitment: 30, reasons: [pace, noPhotos] },
    },
    {
      id: "BO-C2",
      name: "La Table",
      accountManagerId: camille,
      candidate: {
        daysLeftInCommitment: 40,
        reasons: [
          { ...noMenu, action: "Ask for the menu, with prices" },
          { ...pace, action: "Find the seated bookings still needed" },
          { ...noWeekendSlots, action: "Ask to open weekend slots" },
        ],
      },
      similar: {
        count: 7,
        medians: {
          photoCount: 12,
          weekendSlotCount: 6.5,
          seatedBookingCount: 18,
        },
      },
    },
    {
      id: "BO-C3",
      name: "Chez Paul",
      accountManagerId: camille,
      candidate: { daysLeftInCommitment: 10, reasons: [pace, noMenu] },
      similar: { count: 3 },
    },
    {
      id: "BO-C4",
      name: "Au Bon Accueil",
      accountManagerId: camille,
      activationState: "activated",
    },
    {
      id: "BO-H1",
      name: "L'Autre Rive",
      accountManagerId: hugo,
      candidate: {
        daysLeftInCommitment: 5,
        reasons: [pace, noWeekendSlots, noMenu, noPhotos],
      },
    },
  ]);
  await seedLastSync(lastNight);
};

const callListQuery = `
  query CallList {
    callList {
      activationScore
      daysLeftInCommitment
      restaurant { id name }
      reasons {
        __typename code weight explanation action
        ... on BookingPaceBelowTrajectoryReason {
          seatedBookingCount expectedSeatedBookingCount daysIntoWindow
          seatedBookingsNeeded
        }
        ... on NoWeekendSlotsOpenReason { weekendSlotCount }
        ... on NoMenuReason { dishCount }
      }
      similarRestaurants {
        __typename
        ... on SimilarRestaurantMedians {
          area similarRestaurantCount medianPhotoCount medianWeekendSlotCount
          medianSeatedBookingCount
        }
        ... on NotEnoughSimilarRestaurants { area similarRestaurantCount }
      }
    }
  }
`;

const callListIdsQuery =
  "query { callList { restaurant { id } activationScore } }";

let system: SystemUnderTest;

beforeEach(async () => {
  system = await createSystemUnderTest();
  await pool.query(`
    TRUNCATE cockpit.restaurant_activations, cockpit.call_list_candidates,
      cockpit.activation_score_reasons, cockpit.similar_restaurants, cockpit.syncs,
      cockpit.activation_score_reason_catalog, cockpit.follow_ups
  `);
});

afterEach(async () => {
  await system.close();
});

afterAll(async () => {
  await pool.end();
});

const callListIdsOf = async (persona: string) => {
  const { body } = await system.queryGraphQL({
    query: callListIdsQuery,
    persona,
  });

  return body.data.callList.map(
    (entry: { restaurant: { id: string } }) => entry.restaurant.id,
  );
};

describe("Demo login", () => {
  it("Given a demo visitor with no persona yet, when they list the personas, then each role can be picked", async () => {
    const { body } = await system.queryGraphQL({
      query: "{ personas { id name role } }",
    });

    expect(body.errors).toBeUndefined();
    expect(
      new Set(body.data.personas.map(({ role }: { role: string }) => role)),
    ).toEqual(
      new Set([
        "ACCOUNT_MANAGER",
        "TEAM_LEAD",
        "HEAD_OF_SALES",
        "ONBOARDING_TEAM",
      ]),
    );
    expect(body.data.personas).toContainEqual({
      id: camille,
      name: "Camille Laurent",
      role: "ACCOUNT_MANAGER",
    });
  });

  it("Given a persona picked earlier, when the cockpit asks who it acts as, then the API answers with that persona's name and role", async () => {
    const { body } = await system.queryGraphQL({
      query: "{ currentPersona { id name role } }",
      persona: hugo,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.currentPersona).toEqual({
      id: hugo,
      name: "Hugo Martin",
      role: "ACCOUNT_MANAGER",
    });
  });

  it.each([
    ["a persona the roster no longer knows", "account-manager-99"],
    ["no persona", undefined],
  ])(
    "Given %s, when the cockpit asks who it acts as, then the API answers none, so the visitor picks again",
    async (_, persona) => {
      const { body } = await system.queryGraphQL({
        query: "{ currentPersona { id } }",
        persona,
      });

      expect(body.errors).toBeUndefined();
      expect(body.data.currentPersona).toBeNull();
    },
  );

  it("Given no persona, when the call list is read, then the request is refused as unauthenticated", async () => {
    await seedPortfolios();

    const { body } = await system.queryGraphQL({ query: callListIdsQuery });

    expect(body.data).toBeNull();
    expect(body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
  });

  it("Given a persona the roster does not know, when the call list is read, then the request is refused as unauthenticated", async () => {
    const { body } = await system.queryGraphQL({
      query: callListIdsQuery,
      persona: "account-manager-99",
    });

    expect(body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
  });

  it.each([teamLead, onboardingTeam])(
    "Given the persona %s, when the call list is read, then it is forbidden",
    async (persona) => {
      await seedPortfolios();

      const { body } = await system.queryGraphQL({
        query: callListIdsQuery,
        persona,
      });

      expect(body.data).toBeNull();
      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );
});

describe("Call list of an account manager", () => {
  it("Given at-risk restaurants in two portfolios, when an account manager reads their call list, then it holds only theirs, by activation score then days left in the commitment", async () => {
    await seedPortfolios();

    const { body } = await system.queryGraphQL({
      query: callListIdsQuery,
      persona: camille,
    });

    expect(body.errors).toBeUndefined();
    // Nobody has followed them up yet: each score holds the 10 points of that reason.
    expect(body.data.callList).toEqual([
      { restaurant: { id: "BO-C2" }, activationScore: 85 },
      { restaurant: { id: "BO-C3" }, activationScore: 65 },
      { restaurant: { id: "BO-C1" }, activationScore: 65 },
    ]);
    expect(await callListIdsOf(hugo)).toEqual(["BO-H1"]);
  });

  it("Given more candidates than a screen holds, when the call list is read, then none is left out", async () => {
    await seedRestaurants(
      Array.from({ length: 40 }, (_, index) => ({
        id: `BO-${String(index).padStart(2, "0")}`,
        name: `Restaurant ${index}`,
        accountManagerId: camille,
        candidate: { daysLeftInCommitment: index, reasons: [pace] },
      })),
    );

    expect(await callListIdsOf(camille)).toHaveLength(40);
  });

  it("Given an activated restaurant, when its account manager reads their call list and their portfolio, then it is only in the portfolio", async () => {
    await seedPortfolios();

    const { body } = await system.queryGraphQL({
      query: "{ portfolio { id name activationState } }",
      persona: camille,
    });

    expect(await callListIdsOf(camille)).not.toContain("BO-C4");
    expect(body.data.portfolio).toEqual([
      { id: "BO-C4", name: "Au Bon Accueil", activationState: "ACTIVATED" },
      { id: "BO-C3", name: "Chez Paul", activationState: "NOT_ACTIVATED" },
      { id: "BO-C2", name: "La Table", activationState: "NOT_ACTIVATED" },
      { id: "BO-C1", name: "Le Comptoir", activationState: "NOT_ACTIVATED" },
    ]);
  });

  it("Given a restaurant with reasons and enough similar restaurants, when the call list is read, then it shows each reason with its action, the weightiest first, and the medians of its area", async () => {
    await seedPortfolios();

    const { body } = await system.queryGraphQL({
      query: callListQuery,
      persona: camille,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.callList[0]).toEqual({
      activationScore: 85,
      daysLeftInCommitment: 40,
      restaurant: { id: "BO-C2", name: "La Table" },
      reasons: [
        {
          __typename: "BookingPaceBelowTrajectoryReason",
          code: "booking_pace_below_trajectory",
          weight: 40,
          explanation: "booking_pace_below_trajectory explained",
          action: "Find the seated bookings still needed",
          seatedBookingCount: 3,
          expectedSeatedBookingCount: 10,
          daysIntoWindow: 30,
          seatedBookingsNeeded: 7,
        },
        {
          __typename: "NoWeekendSlotsOpenReason",
          code: "no_weekend_slots_open",
          weight: 20,
          explanation: "no_weekend_slots_open explained",
          action: "Ask to open weekend slots",
          weekendSlotCount: 0,
        },
        {
          __typename: "NoMenuReason",
          code: "no_menu",
          weight: 15,
          explanation: "no_menu explained",
          action: "Ask for the menu, with prices",
          dishCount: 0,
        },
        {
          __typename: "NoFollowUpYetReason",
          code: "no_follow_up_yet",
          weight: 10,
          explanation: "No follow-up recorded yet",
          action: "Call the restaurant: nobody has followed it up yet",
        },
      ],
      similarRestaurants: {
        __typename: "SimilarRestaurantMedians",
        area: "Lyon 1er",
        similarRestaurantCount: 7,
        medianPhotoCount: 12,
        medianWeekendSlotCount: 6.5,
        medianSeatedBookingCount: 18,
      },
    });
  });

  it("Given a restaurant with every kind of reason, when the call list is read, then each reason comes with the numbers the cockpit puts into words", async () => {
    await seedRestaurants([
      {
        id: "BO-C1",
        name: "Le Comptoir",
        accountManagerId: camille,
        candidate: {
          daysLeftInCommitment: 30,
          reasons: [
            pace,
            { code: "provisional_activation_lost", weight: 30 },
            noWeekendSlots,
            noMenu,
            noPhotos,
          ],
        },
      },
    ]);

    const { body } = await system.queryGraphQL({
      query: `query {
        callList {
          reasons {
            __typename
            ... on BookingPaceBelowTrajectoryReason {
              seatedBookingCount expectedSeatedBookingCount daysIntoWindow
              daysLeftInWindow seatedBookingsNeeded
              activationSeatedBookingThreshold activationWindowDays
            }
            ... on ProvisionalActivationLostReason {
              seatedBookingCount lateNoShowCount activationSeatedBookingThreshold
            }
            ... on NoWeekendSlotsOpenReason { weekendSlotCount }
            ... on NoMenuReason { dishCount }
            ... on NoPhotosReason { photoCount }
          }
        }
      }`,
      persona: camille,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.callList[0].reasons).toEqual([
      {
        __typename: "BookingPaceBelowTrajectoryReason",
        seatedBookingCount: 3,
        expectedSeatedBookingCount: 10,
        // Live for 55 days: the window's 30 days are behind it.
        daysIntoWindow: 30,
        daysLeftInWindow: 0,
        seatedBookingsNeeded: 7,
        activationSeatedBookingThreshold: 10,
        activationWindowDays: 30,
      },
      {
        __typename: "ProvisionalActivationLostReason",
        seatedBookingCount: 8,
        lateNoShowCount: 3,
        activationSeatedBookingThreshold: 10,
      },
      { __typename: "NoWeekendSlotsOpenReason", weekendSlotCount: 0 },
      { __typename: "NoMenuReason", dishCount: 0 },
      { __typename: "NoPhotosReason", photoCount: 0 },
      { __typename: "NoFollowUpYetReason" },
    ]);
  });

  it("Given a known reason whose facts miss a number, when the call list is read, then it fails rather than show the reason without its numbers", async () => {
    await seedRestaurants([
      {
        id: "BO-C1",
        name: "Le Comptoir",
        accountManagerId: camille,
        candidate: {
          daysLeftInCommitment: 30,
          reasons: [{ ...noPhotos, facts: {} }],
        },
      },
    ]);

    const { body } = await system.queryGraphQL({
      query: callListQuery,
      persona: camille,
    });

    expect(body.data).toBeNull();
    expect(body.errors[0].extensions.code).toBe("INTERNAL_SERVER_ERROR");
  });

  it("Given a reason the API does not know yet, when the call list is read, then it comes as another reason, with dbt's text", async () => {
    await seedRestaurants([
      {
        id: "BO-C1",
        name: "Le Comptoir",
        accountManagerId: camille,
        candidate: {
          daysLeftInCommitment: 30,
          reasons: [
            {
              code: "a_reason_from_a_later_mart",
              weight: 10,
              action: "Ask about it",
            },
          ],
        },
      },
    ]);

    const { body } = await system.queryGraphQL({
      query: callListQuery,
      persona: camille,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.callList[0].reasons).toEqual([
      {
        __typename: "OtherReason",
        code: "a_reason_from_a_later_mart",
        weight: 10,
        explanation: "a_reason_from_a_later_mart explained",
        action: "Ask about it",
      },
      {
        __typename: "NoFollowUpYetReason",
        code: "no_follow_up_yet",
        weight: 10,
        explanation: "No follow-up recorded yet",
        action: "Call the restaurant: nobody has followed it up yet",
      },
    ]);
  });

  it("Given fewer than 5 similar restaurants, when the call list is read, then the comparison says there are not enough of them, with no median", async () => {
    await seedPortfolios();

    const { body } = await system.queryGraphQL({
      query: callListQuery,
      persona: camille,
    });

    expect(body.data.callList[1].similarRestaurants).toEqual({
      __typename: "NotEnoughSimilarRestaurants",
      area: "Lyon 1er",
      similarRestaurantCount: 3,
    });
  });

  it("Given a longer call list, when its reasons and similar restaurants are read, then the database is queried as often as for a single restaurant", async () => {
    await seedRestaurants([
      {
        id: "BO-ONE",
        name: "Seul",
        accountManagerId: hugo,
        candidate: { daysLeftInCommitment: 3, reasons: [pace] },
      },
      ...Array.from({ length: 12 }, (_, index) => ({
        id: `BO-${index}`,
        name: `Restaurant ${index}`,
        accountManagerId: camille,
        candidate: { daysLeftInCommitment: index, reasons: [pace] },
      })),
    ]);

    const queriesForOne = await system.countDatabaseQueries(() =>
      system.queryGraphQL({ query: callListQuery, persona: hugo }),
    );
    const queriesForTwelve = await system.countDatabaseQueries(() =>
      system.queryGraphQL({ query: callListQuery, persona: camille }),
    );

    expect(queriesForTwelve).toBe(queriesForOne);
  });
});

const recordFollowUpMutation = `
  mutation RecordFollowUp($input: RecordFollowUpInput!) {
    recordFollowUp(input: $input) {
      __typename
      ... on FollowUp {
        restaurantId type outcome note followedUpAt accountManagerId accountManagerName
      }
      ... on RestaurantNotInPortfolio { restaurantId }
    }
  }
`;

const recordFollowUp = ({
  persona,
  restaurantId,
  type = "CALL",
  outcome = "REACHED",
  note = "",
}: {
  readonly persona: string;
  readonly restaurantId: string;
  readonly type?: "CALL" | "EMAIL";
  readonly outcome?: "REACHED" | "NOT_REACHED";
  readonly note?: string;
}) =>
  system.queryGraphQL({
    query: recordFollowUpMutation,
    variables: { input: { restaurantId, type, outcome, note } },
    persona,
  });

const followUpViewQuery = `
  query {
    callList {
      restaurant { id }
      activationScore
      isFollowUpOverdue
      reasons { code }
      followUps { type outcome note followedUpAt accountManagerName }
    }
  }
`;

const callListEntryOf = async (persona: string, restaurantId: string) => {
  const { body } = await system.queryGraphQL({
    query: followUpViewQuery,
    persona,
  });
  expect(body.errors).toBeUndefined();

  return body.data.callList.find(
    (entry: { restaurant: { id: string } }) =>
      entry.restaurant.id === restaurantId,
  );
};

describe("Follow-ups", () => {
  it("Given a restaurant of their portfolio, when an account manager records a follow-up, then it is stored with its type, outcome, account manager, date and note", async () => {
    await seedPortfolios();

    const { body } = await recordFollowUp({
      persona: camille,
      restaurantId: "BO-C1",
      type: "EMAIL",
      outcome: "NOT_REACHED",
      note: "  Sent the guide to opening weekend slots.  ",
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.recordFollowUp).toEqual({
      __typename: "FollowUp",
      restaurantId: "BO-C1",
      type: "EMAIL",
      outcome: "NOT_REACHED",
      note: "Sent the guide to opening weekend slots.",
      followedUpAt: "2027-03-02T06:00:00Z",
      accountManagerId: camille,
      accountManagerName: "Camille Laurent",
    });
    expect((await callListEntryOf(camille, "BO-C1")).followUps).toEqual([
      {
        type: "EMAIL",
        outcome: "NOT_REACHED",
        note: "Sent the guide to opening weekend slots.",
        followedUpAt: "2027-03-02T06:00:00Z",
        accountManagerName: "Camille Laurent",
      },
    ]);
  });

  it("Given restaurants nobody has followed up, when the call list is read, then each has the no follow-up yet reason and is overdue", async () => {
    await seedPortfolios();

    const entry = await callListEntryOf(camille, "BO-C3");

    expect(entry.reasons.map(({ code }: { code: string }) => code)).toContain(
      "no_follow_up_yet",
    );
    expect(entry.isFollowUpOverdue).toBe(true);
  });

  it("Given a follow-up just recorded, when the call list is read again, then its reason and its overdue badge are gone, and the list is reordered at once", async () => {
    await seedPortfolios();
    expect(await callListIdsOf(camille)).toEqual(["BO-C2", "BO-C3", "BO-C1"]);

    await recordFollowUp({
      persona: camille,
      restaurantId: "BO-C3",
      outcome: "NOT_REACHED",
    });

    const entry = await callListEntryOf(camille, "BO-C3");
    expect(entry.activationScore).toBe(55);
    expect(entry.reasons.map(({ code }: { code: string }) => code)).toEqual([
      "booking_pace_below_trajectory",
      "no_menu",
    ]);
    expect(entry.isFollowUpOverdue).toBe(false);
    expect(await callListIdsOf(camille)).toEqual(["BO-C2", "BO-C1", "BO-C3"]);
  });

  it("Given a no follow-up yet weight changed in the settings file, when the call list is read after the sync, then the score carries the new weight", async () => {
    await seedRestaurants(
      [
        {
          id: "BO-C1",
          name: "Le Comptoir",
          accountManagerId: camille,
          candidate: { daysLeftInCommitment: 30, reasons: [pace] },
        },
      ],
      { noFollowUpYetWeight: 25 },
    );

    const entry = await callListEntryOf(camille, "BO-C1");

    expect(entry.activationScore).toBe(65);
  });

  it("Given a follow-up more than 7 days old, when the call list is read, then the restaurant is overdue again, without the no follow-up yet reason", async () => {
    await seedPortfolios();
    await recordFollowUp({ persona: camille, restaurantId: "BO-C1" });

    system.setClock("2027-03-09T06:00:01Z");
    const entry = await callListEntryOf(camille, "BO-C1");

    expect(entry.isFollowUpOverdue).toBe(true);
    expect(entry.reasons.map(({ code }: { code: string }) => code)).toEqual([
      "booking_pace_below_trajectory",
      "no_photos",
    ]);
  });

  it.each([
    ["a restaurant of another portfolio", "BO-H1"],
    ["a restaurant that does not exist", "BO-UNKNOWN"],
  ])(
    "Given %s, when an account manager records a follow-up of it, then the answer says it is not in their portfolio, and nothing is recorded",
    async (_, restaurantId) => {
      await seedPortfolios();

      const { body } = await recordFollowUp({
        persona: camille,
        restaurantId,
      });

      expect(body.errors).toBeUndefined();
      expect(body.data.recordFollowUp).toEqual({
        __typename: "RestaurantNotInPortfolio",
        restaurantId,
      });
      expect((await callListEntryOf(hugo, "BO-H1")).followUps).toEqual([]);
    },
  );

  it("Given a restaurant a colleague followed up before it changed portfolio, when its new account manager reads the call list, then the colleague's follow-up shows, the latest first", async () => {
    await seedPortfolios();
    await recordFollowUp({
      persona: hugo,
      restaurantId: "BO-H1",
      note: "Menu promised for Friday.",
    });
    system.setClock("2027-03-02T09:30:00Z");
    // The next sync moves the restaurant to Camille's portfolio.
    for (const table of ["restaurant_activations", "call_list_candidates"]) {
      await pool.query(
        `UPDATE cockpit.${table} SET account_manager_id = $1 WHERE restaurant_id = $2`,
        [camille, "BO-H1"],
      );
    }
    await recordFollowUp({
      persona: camille,
      restaurantId: "BO-H1",
      outcome: "NOT_REACHED",
    });

    const entry = await callListEntryOf(camille, "BO-H1");

    expect(
      entry.followUps.map(
        ({ accountManagerName, note }: Record<string, string>) => ({
          accountManagerName,
          note,
        }),
      ),
    ).toEqual([
      { accountManagerName: "Camille Laurent", note: "" },
      { accountManagerName: "Hugo Martin", note: "Menu promised for Friday." },
    ]);
  });

  it("Given a note longer than 500 characters, when a follow-up is recorded, then it is refused and nothing is recorded", async () => {
    await seedPortfolios();

    const { body } = await recordFollowUp({
      persona: camille,
      restaurantId: "BO-C1",
      note: "x".repeat(501),
    });

    expect(body.errors[0].extensions.code).toBe("BAD_USER_INPUT");
    expect((await callListEntryOf(camille, "BO-C1")).followUps).toEqual([]);
  });

  it.each([teamLead, onboardingTeam])(
    "Given the persona %s, when it records a follow-up, then it is forbidden",
    async (persona) => {
      await seedPortfolios();

      const { body } = await recordFollowUp({
        persona,
        restaurantId: "BO-C1",
      });

      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );
});

describe("Date of the data", () => {
  const freshnessQuery = "{ dataFreshness { syncedAt asOfDay isStale } }";

  it("Given a sync last night, when an account manager reads the date of the data, then it shows that sync, with no banner", async () => {
    await seedLastSync(lastNight);

    const { body } = await system.queryGraphQL({
      query: freshnessQuery,
      persona: camille,
    });

    expect(body.data.dataFreshness).toEqual({
      syncedAt: "2027-03-01T20:30:00Z",
      asOfDay: "2027-03-01",
      isStale: false,
    });
  });

  it("Given a last sync more than 36 hours old, when the date of the data is read, then it is stale and the cockpit shows a banner", async () => {
    await seedLastSync(lastNight);
    system.setClock("2027-03-03T08:30:01Z");

    const { body } = await system.queryGraphQL({
      query: freshnessQuery,
      persona: camille,
    });

    expect(body.data.dataFreshness.isStale).toBe(true);
  });

  it("Given no sync yet, when the date of the data is read, then there is none", async () => {
    const { body } = await system.queryGraphQL({
      query: freshnessQuery,
      persona: camille,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.dataFreshness).toBeNull();
  });
});

describe("Query limits", () => {
  it("Given a query that asks for the same fields many times over, when it is sent, then it is rejected as too complex", async () => {
    const aliases = Array.from(
      { length: 40 },
      (_, index) => `copy${index}: personas { id name role }`,
    ).join(" ");

    const { body } = await system.queryGraphQL({ query: `{ ${aliases} }` });

    expect(body.data).toBeUndefined();
    expect(body.errors[0].extensions.code).toBe("QUERY_TOO_COMPLEX");
  });
});
