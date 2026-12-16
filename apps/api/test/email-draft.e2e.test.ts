import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { followUpsTable } from "#src/modules/activation/infrastructure/persistence/follow-ups.table";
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

// DATABASE_URL is the test database here (vitest.e2e.config.ts). The scenarios seed the cockpit
// schema as a sync would leave it; the AI is the recording stub of the system under test.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

const camille = "account-manager-01";
const hugo = "account-manager-02";
const teamLead = "team-lead-01";

type SeededReason = {
  readonly code: string;
  readonly weight: number;
  readonly action: string;
  readonly facts: Record<string, number>;
};

const pace: SeededReason = {
  code: "booking_pace_below_trajectory",
  weight: 40,
  action: "Find the seated bookings still needed",
  facts: {
    seated_booking_count: 3,
    expected_seated_booking_count: 6.0,
    days_since_live: 18,
    days_left_in_window: 12,
    seated_bookings_needed: 7,
    activation_seated_booking_threshold: 10,
    activation_window_days: 30,
  },
};
const noWeekendSlots: SeededReason = {
  code: "no_weekend_slots_open",
  weight: 20,
  action: "Ask to open Friday evening and weekend slots",
  facts: { weekend_slot_count: 0 },
};
const noMenu: SeededReason = {
  code: "no_menu",
  weight: 15,
  action: "Ask for the menu, with prices",
  facts: { dish_count: 0 },
};

type SeededCandidate = {
  readonly id: string;
  readonly name: string;
  readonly accountManagerId: string;
  readonly reasons: ReadonlyArray<SeededReason>;
  readonly similar:
    | { readonly count: number }
    | {
        readonly count: number;
        readonly medians: {
          readonly photoCount: number;
          readonly weekendSlotCount: number;
          readonly seatedBookingCount: number;
        };
      };
};

const seedCandidate = async ({
  id,
  name,
  accountManagerId,
  reasons,
  similar,
}: SeededCandidate): Promise<void> => {
  const medians = "medians" in similar ? similar.medians : undefined;

  await database.insert(restaurantActivationsTable).values({
    restaurantId: id,
    crmAccountId: `CRM-${id}`,
    accountManagerId,
    restaurantName: name,
    city: "Lyon",
    postalCode: "69001",
    signedOn: "2027-01-28",
    wentLiveOn: "2027-02-12",
    cohortMonth: "2027-02-01",
    daysSinceLive: 18,
    seatedBookingCount: 3,
    activationState: "not_activated",
    isActivationProvisional: true,
    churnedOn: null,
    isChurned: false,
  });
  await database.insert(similarRestaurantsTable).values({
    restaurantId: id,
    area: "Lyon 1er",
    similarRestaurantCount: similar.count,
    hasEnoughSimilarRestaurants: medians !== undefined,
    medianPhotoCount: medians?.photoCount ?? null,
    medianWeekendSlotCount: medians?.weekendSlotCount ?? null,
    medianSeatedBookingCount: medians?.seatedBookingCount ?? null,
  });
  await database.insert(callListCandidatesTable).values({
    restaurantId: id,
    accountManagerId,
    restaurantName: name,
    area: "Lyon 1er",
    wentLiveOn: "2027-02-12",
    daysSinceLive: 18,
    activationState: "not_activated",
    isActivationProvisional: true,
    activationScore: reasons.reduce((sum, { weight }) => sum + weight, 0),
    reasonCount: reasons.length,
    commitmentEndsOn: "2027-04-28",
    daysLeftInCommitment: 57,
  });
  for (const { code, weight, action, facts } of reasons) {
    await database.insert(activationScoreReasonsTable).values({
      restaurantId: id,
      reason: code,
      weight,
      explanation: `${code} explained`,
      action,
      facts,
    });
  }
};

// La Table has an area to compare with; Chez Paul has too few similar restaurants. Hugo's
// restaurant is not Camille's.
const seedCallLists = async (): Promise<void> => {
  // Weightier than any reason of dbt: still no reason to write to the restaurant.
  await database.insert(activationScoreReasonCatalogTable).values({
    reason: "no_follow_up_yet",
    weight: 50,
    action: "Call the restaurant: nobody has followed it up yet",
    computedBy: "api",
  });
  await seedCandidate({
    id: "BO-C1",
    name: "La Table",
    accountManagerId: camille,
    reasons: [noMenu, pace, noWeekendSlots],
    similar: {
      count: 7,
      medians: { photoCount: 12, weekendSlotCount: 6, seatedBookingCount: 18 },
    },
  });
  await seedCandidate({
    id: "BO-C2",
    name: "Chez Paul",
    accountManagerId: camille,
    reasons: [noMenu],
    similar: { count: 3 },
  });
  await seedCandidate({
    id: "BO-H1",
    name: "L'Autre Rive",
    accountManagerId: hugo,
    reasons: [pace],
    similar: { count: 3 },
  });
  await database.insert(syncsTable).values({
    syncedAt: "2027-03-01T20:30:00Z",
    asOfDay: "2027-03-01",
    restaurantCount: 3,
    cohortCount: 1,
    changedRowCount: 3,
  });
};

const emailDraftQuery = `
  query EmailDraft($restaurantId: ID!) {
    emailDraft(restaurantId: $restaurantId) {
      __typename
      ... on EmailDraft { restaurantId language subject body }
      ... on RestaurantNotInCallList { restaurantId }
      ... on DraftUnavailable { restaurantId }
    }
  }
`;

let system: SystemUnderTest;

const askForDraft = async ({
  restaurantId,
  persona = camille,
}: {
  readonly restaurantId: string;
  readonly persona?: string;
}) => {
  const { body } = await system.queryGraphQL({
    query: emailDraftQuery,
    variables: { restaurantId },
    persona,
  });

  return body;
};

beforeEach(async () => {
  system = await createSystemUnderTest();
  await pool.query(`
    TRUNCATE cockpit.restaurant_activations, cockpit.call_list_candidates,
      cockpit.activation_score_reasons, cockpit.similar_restaurants, cockpit.syncs,
      cockpit.activation_score_reason_catalog, cockpit.follow_ups
  `);
  await seedCallLists();
});

afterEach(async () => {
  await system.close();
});

afterAll(async () => {
  await pool.end();
});

describe("Draft an email from computed facts", () => {
  it("Given a restaurant of the call list, when its account manager asks for a draft, then the AI receives only computed facts: the two weightiest reasons of dbt, the medians of similar restaurants and the restaurant's language", async () => {
    await askForDraft({ restaurantId: "BO-C1" });

    expect(system.factsSentToDraftWriter()).toEqual([
      {
        language: "fr",
        accountManagerName: "Camille Laurent",
        restaurant: {
          name: "La Table",
          city: "Lyon",
          daysSinceLive: 18,
          seatedBookingCount: 3,
        },
        reasons: [
          {
            code: "booking_pace_below_trajectory",
            explanation: "booking_pace_below_trajectory explained",
            action: "Find the seated bookings still needed",
            facts: {
              kind: "booking_pace_below_trajectory",
              seatedBookingCount: 3,
              expectedSeatedBookingCount: 6,
              daysIntoWindow: 18,
              daysLeftInWindow: 12,
              seatedBookingsNeeded: 7,
              activationSeatedBookingThreshold: 10,
              activationWindowDays: 30,
            },
          },
          {
            code: "no_weekend_slots_open",
            explanation: "no_weekend_slots_open explained",
            action: "Ask to open Friday evening and weekend slots",
            facts: { kind: "no_weekend_slots_open", weekendSlotCount: 0 },
          },
        ],
        similarRestaurants: {
          kind: "medians",
          area: "Lyon 1er",
          similarRestaurantCount: 7,
          medianPhotoCount: 12,
          medianWeekendSlotCount: 6,
          medianSeatedBookingCount: 18,
        },
        missingInformation: [],
      },
    ]);
  });

  it("Given a follow-up whose note names someone, when the account manager asks for a draft, then the note never reaches the AI", async () => {
    await database.insert(followUpsTable).values({
      restaurantId: "BO-C1",
      accountManagerId: camille,
      type: "call",
      outcome: "reached",
      note: "Parlé à Marie Dupont, 06 12 34 56 78",
      followedUpAt: "2027-02-28T09:30:00Z",
    });

    await askForDraft({ restaurantId: "BO-C1" });

    const [facts] = system.factsSentToDraftWriter();
    expect(facts).toBeDefined();
    expect(JSON.stringify(facts)).not.toMatch(/Marie|06 12/);
  });

  it("Given a restaurant with too few similar restaurants, when its account manager asks for a draft, then the facts say the comparison is missing, and the French draft says so and proposes the action of its reason", async () => {
    const body = await askForDraft({ restaurantId: "BO-C2" });

    expect(system.factsSentToDraftWriter()[0]?.missingInformation).toEqual([
      "similar_restaurant_medians",
    ]);
    expect(body.errors).toBeUndefined();
    const draft = body.data.emailDraft;
    expect(draft).toMatchObject({
      __typename: "EmailDraft",
      restaurantId: "BO-C2",
      language: "FR",
    });
    expect(draft.body).toContain(
      "Nous n'avons pas encore assez de restaurants comparables dans votre quartier",
    );
    expect(draft.body).toContain(
      "Je vous propose de :\n- publier votre carte, avec les prix",
    );
    expect(draft.body).not.toMatch(/médiane/);
  });

  it("Given a restaurant with several reasons, when its account manager asks for a draft, then it proposes the actions of the two weightiest only", async () => {
    const body = await askForDraft({ restaurantId: "BO-C1" });

    const proposals = body.data.emailDraft.body
      .split("\n")
      .filter((line: string) => line.startsWith("- "));
    expect(proposals).toEqual([
      "- ouvrir quelques créneaux supplémentaires, notamment le week-end, et compléter votre page",
      "- ouvrir des créneaux le vendredi soir et le week-end",
    ]);
  });

  it.each([
    ["offers a discount", "Profitez d'une remise de 20 % ce mois-ci."],
    ["promises revenue", "Votre chiffre d'affaires va doubler."],
    [
      "sells a paid option",
      "Passez à l'offre premium pour plus de visibilité.",
    ],
  ])(
    "Given an AI whose draft %s, when the account manager asks for a draft, then they get none",
    async (_, sentence) => {
      system.draftWriterAnswersWith({
        subject: "Faisons le point",
        body: `Bonjour,\n\n${sentence}\n\nBien à vous`,
      });

      const body = await askForDraft({ restaurantId: "BO-C1" });

      expect(body.data.emailDraft).toEqual({
        __typename: "DraftUnavailable",
        restaurantId: "BO-C1",
      });
    },
  );

  it("Given an AI that does not answer, when the account manager asks for a draft, then they are told no draft is available", async () => {
    system.draftWriterFails();

    const body = await askForDraft({ restaurantId: "BO-C1" });

    expect(body.errors).toBeUndefined();
    expect(body.data.emailDraft.__typename).toBe("DraftUnavailable");
  });

  it("Given a restaurant of a colleague's call list, when an account manager asks for a draft, then none is written and the AI receives nothing", async () => {
    const body = await askForDraft({ restaurantId: "BO-H1" });

    expect(body.data.emailDraft).toEqual({
      __typename: "RestaurantNotInCallList",
      restaurantId: "BO-H1",
    });
    expect(system.factsSentToDraftWriter()).toEqual([]);
  });

  it("Given a team lead, when they ask for a draft, then the API refuses their role", async () => {
    const body = await askForDraft({
      restaurantId: "BO-C1",
      persona: teamLead,
    });

    expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    expect(system.factsSentToDraftWriter()).toEqual([]);
  });
});
