import { asc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { followUpsTable } from "#src/modules/activation/infrastructure/persistence/follow-ups.table";
import { syncCockpit } from "#src/modules/reverse-etl/infrastructure/persistence/sync-cockpit";
import { createTestClock } from "#src/shared/application/testing/test-clock";
import {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  blockedRestaurantsTable,
  callListCandidatesTable,
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  syncsTable,
  thresholdValidationsTable,
} from "#src/shared/infrastructure/database/cockpit.tables";
import { readLastSync } from "#src/shared/infrastructure/database/last-sync";
import * as schema from "#src/shared/infrastructure/database/schema";
import { testDatabaseUrl } from "./test-database-url";

const pool = new Pool({ connectionString: testDatabaseUrl });
const database = drizzle(pool, { schema });

const firstNight = Temporal.Instant.from("2026-12-14T20:30:00Z");
const secondNight = Temporal.Instant.from("2026-12-15T20:30:00Z");

// The marts as dbt builds them (dbt/models/marts): nullable columns, counts as bigint.
const createMarts = async (): Promise<void> => {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS analytics;
    DROP TABLE IF EXISTS analytics.restaurant_activation, analytics.cohort_activation,
      analytics.threshold_validation, analytics.quarantine_counts,
      analytics.call_list_candidates, analytics.activation_score_reasons,
      analytics.similar_restaurants, analytics.activation_score_reason_catalog,
      analytics.blocked_restaurants;
    CREATE TABLE analytics.restaurant_activation (
      restaurant_id text, crm_account_id text, account_manager_id text, restaurant_name text,
      city text, postal_code text, signed_on date, went_live_on date, cohort_month date,
      days_since_live integer, seated_booking_count bigint, activation_state text,
      is_activation_provisional boolean, churned_on date, is_churned boolean, as_of_day date
    );
    CREATE TABLE analytics.cohort_activation (
      cohort_month date, live_restaurant_count bigint, activated_count bigint,
      activation_rate numeric, churned_count bigint, is_provisional boolean, as_of_day date
    );
    CREATE TABLE analytics.threshold_validation (
      cohort_month date, activated_count bigint, activated_churned_count bigint,
      activated_churn_rate numeric, not_activated_count bigint,
      not_activated_churned_count bigint, not_activated_churn_rate numeric,
      churn_rate_gap numeric, is_final boolean, as_of_day date
    );
    CREATE TABLE analytics.quarantine_counts (
      source text, quarantine_reason text, quarantined_record_count bigint
    );
    CREATE TABLE analytics.call_list_candidates (
      restaurant_id text, account_manager_id text, restaurant_name text, area text,
      went_live_on date, days_since_live integer, activation_state text,
      is_activation_provisional boolean, activation_score bigint, reason_count bigint,
      commitment_ends_on date, days_left_in_commitment integer, as_of_day date
    );
    CREATE TABLE analytics.activation_score_reasons (
      restaurant_id text, reason text, weight integer, explanation text, action text,
      facts jsonb, as_of_day date
    );
    CREATE TABLE analytics.activation_score_reason_catalog (
      reason text, weight integer, action text, computed_by text
    );
    CREATE TABLE analytics.similar_restaurants (
      restaurant_id text, area text, similar_restaurant_count bigint,
      has_enough_similar_restaurants boolean, median_photo_count double precision,
      median_weekend_slot_count double precision, median_seated_booking_count double precision,
      as_of_day date
    );
    CREATE TABLE analytics.blocked_restaurants (
      restaurant_id text, restaurant_name text, city text, signed_on date,
      days_since_signature integer, is_menu_missing boolean, is_bank_details_missing boolean,
      is_photos_missing boolean, as_of_day date
    );
  `);
};

type MartRestaurant = {
  readonly restaurantId: string;
  readonly seatedBookingCount: number;
  readonly asOfDay: string;
};

const insertMartRestaurants = async (
  restaurants: ReadonlyArray<MartRestaurant>,
): Promise<void> => {
  for (const { restaurantId, seatedBookingCount, asOfDay } of restaurants) {
    await pool.query(
      `INSERT INTO analytics.restaurant_activation VALUES (
        $1::text, 'CRM-' || $1::text, 'AM-1', 'Chez ' || $1::text, 'Lyon', '69001',
        '2026-10-01', '2026-10-10', '2026-10-01', $3::date - date '2026-10-10', $2::bigint,
        CASE WHEN $2::bigint >= 10 THEN 'activated' ELSE 'not_activated' END,
        false, null, false, $3::date
      )`,
      [restaurantId, seatedBookingCount, asOfDay],
    );
  }
};

const insertMartCohort = async ({
  asOfDay,
  activatedCount,
}: {
  readonly asOfDay: string;
  readonly activatedCount: number;
}): Promise<void> => {
  await pool.query(
    `INSERT INTO analytics.cohort_activation
     VALUES ('2026-10-01', 2, $1::bigint, round($1::bigint / 2.0, 4), 0, false, $2::date)`,
    [activatedCount, asOfDay],
  );
  await pool.query(
    `INSERT INTO analytics.threshold_validation
     VALUES ('2026-10-01', $1::bigint, 0, 0, 2 - $1::bigint, 0, null, null, false, $2::date)`,
    [activatedCount, asOfDay],
  );
};

// The first night: two restaurants, one of them activated, and one CRM signature quarantined.
const buildFirstNightMarts = async (): Promise<void> => {
  await insertMartRestaurants([
    { restaurantId: "BO-1", seatedBookingCount: 12, asOfDay: "2026-12-14" },
    { restaurantId: "BO-2", seatedBookingCount: 4, asOfDay: "2026-12-14" },
  ]);
  await insertMartCohort({ asOfDay: "2026-12-14", activatedCount: 1 });
  await pool.query(
    "INSERT INTO analytics.quarantine_counts VALUES ('crm', 'missing_back_office_id', 1)",
  );
};

const insertMartReasons = async (
  reasons: ReadonlyArray<{
    readonly restaurantId: string;
    readonly reason: string;
    readonly weight: number;
  }>,
): Promise<void> => {
  for (const { restaurantId, reason, weight } of reasons) {
    await pool.query(
      `INSERT INTO analytics.activation_score_reasons
       VALUES ($1, $2, $3, $2, 'Fix it', jsonb_build_object('weight', $3::integer), '2026-12-14')`,
      [restaurantId, reason, weight],
    );
  }
};

// BO-2 is at risk: its pace is below the trajectory and it has no menu; its area has too few
// activated restaurants to compare it with.
const buildCallListMarts = async (): Promise<void> => {
  await pool.query(`
    INSERT INTO analytics.call_list_candidates VALUES (
      'BO-2', 'AM-1', 'Chez BO-2', 'Lyon 1er', '2026-10-10', 65, 'not_activated', false, 55, 2,
      '2027-01-01', 18, '2026-12-14'
    );
    INSERT INTO analytics.similar_restaurants VALUES
      ('BO-1', 'Lyon 1er', 0, false, null, null, null, '2026-12-14'),
      ('BO-2', 'Lyon 1er', 1, false, null, null, null, '2026-12-14');
  `);
  await insertMartReasons([
    {
      restaurantId: "BO-2",
      reason: "booking_pace_below_trajectory",
      weight: 40,
    },
    { restaurantId: "BO-2", reason: "no_menu", weight: 15 },
  ]);
};

const rebuildMarts = async (): Promise<void> => {
  await pool.query(`
    TRUNCATE analytics.restaurant_activation, analytics.cohort_activation,
      analytics.threshold_validation, analytics.quarantine_counts,
      analytics.call_list_candidates, analytics.activation_score_reasons,
      analytics.similar_restaurants, analytics.activation_score_reason_catalog,
      analytics.blocked_restaurants
  `);
};

// Signed on 30 November, not live 14 days later: blocked, with no bank details and no photos.
const insertMartBlockedRestaurant = async ({
  restaurantId,
  asOfDay,
}: {
  readonly restaurantId: string;
  readonly asOfDay: string;
}): Promise<void> => {
  await pool.query(
    `INSERT INTO analytics.blocked_restaurants VALUES (
      $1::text, 'Chez ' || $1::text, 'Nantes', '2026-11-30', $2::date - date '2026-11-30',
      false, true, true, $2::date
    )`,
    [restaurantId, asOfDay],
  );
};

// The reason catalog mart, with the weights of the settings file.
const insertMartReasonCatalog = async (
  noFollowUpYetWeight: number,
): Promise<void> => {
  await pool.query(
    `INSERT INTO analytics.activation_score_reason_catalog VALUES
      ('booking_pace_below_trajectory', 40, 'Find the seated bookings still needed', 'dbt'),
      ('no_follow_up_yet', $1::integer, 'Call the restaurant', 'api')`,
    [noFollowUpYetWeight],
  );
};

const readCockpit = async () => ({
  restaurants: await database
    .select()
    .from(restaurantActivationsTable)
    .orderBy(asc(restaurantActivationsTable.restaurantId)),
  cohorts: await database.select().from(cohortActivationsTable),
  thresholdValidations: await database.select().from(thresholdValidationsTable),
  quarantineCounts: await database.select().from(quarantineCountsTable),
  callListCandidates: await database.select().from(callListCandidatesTable),
  reasons: await database
    .select()
    .from(activationScoreReasonsTable)
    .orderBy(asc(activationScoreReasonsTable.reason)),
  similarRestaurants: await database.select().from(similarRestaurantsTable),
  blockedRestaurants: await database
    .select()
    .from(blockedRestaurantsTable)
    .orderBy(asc(blockedRestaurantsTable.restaurantId)),
  reasonCatalog: await database
    .select()
    .from(activationScoreReasonCatalogTable)
    .orderBy(asc(activationScoreReasonCatalogTable.reason)),
  syncs: await database.select().from(syncsTable),
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await createMarts();
  await pool.query(`
    TRUNCATE cockpit.restaurant_activations, cockpit.cohort_activations,
      cockpit.threshold_validations, cockpit.quarantine_counts, cockpit.syncs,
      cockpit.call_list_candidates, cockpit.activation_score_reasons,
      cockpit.similar_restaurants, cockpit.activation_score_reason_catalog,
      cockpit.follow_ups, cockpit.blocked_restaurants
  `);
});

describe("Reverse ETL into the cockpit schema", () => {
  it("Given built marts and an empty cockpit schema, when the cockpit is synced, then it holds the marts and the date of the sync", async () => {
    await buildFirstNightMarts();

    const result = await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });

    expect(result).toEqual({
      status: "synced",
      changedRowCount: 5,
      lastSync: { syncedAt: firstNight, asOfDay: "2026-12-14" },
    });
    const cockpit = await readCockpit();
    expect(
      cockpit.restaurants.map(
        ({ restaurantId, seatedBookingCount, activationState }) => ({
          restaurantId,
          seatedBookingCount,
          activationState,
        }),
      ),
    ).toEqual([
      {
        restaurantId: "BO-1",
        seatedBookingCount: 12,
        activationState: "activated",
      },
      {
        restaurantId: "BO-2",
        seatedBookingCount: 4,
        activationState: "not_activated",
      },
    ]);
    expect(cockpit.cohorts).toEqual([
      {
        cohortMonth: "2026-10-01",
        liveRestaurantCount: 2,
        activatedCount: 1,
        activationRate: "0.5000",
        churnedCount: 0,
        isProvisional: false,
      },
    ]);
    expect(cockpit.thresholdValidations).toHaveLength(1);
    expect(cockpit.quarantineCounts).toEqual([
      {
        quarantineReason: "missing_back_office_id",
        source: "crm",
        quarantinedRecordCount: 1,
      },
    ]);
    expect(await readLastSync(database)).toEqual({
      syncedAt: firstNight,
      asOfDay: "2026-12-14",
    });
  });

  it("Given a synced cockpit, when the same marts are synced again, then nothing changes and no sync is recorded", async () => {
    await buildFirstNightMarts();
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    const before = await readCockpit();

    const rerun = await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect(rerun).toEqual({
      status: "unchanged",
      changedRowCount: 0,
      lastSync: { syncedAt: firstNight, asOfDay: "2026-12-14" },
    });
    expect(await readCockpit()).toEqual(before);
  });

  it("Given a synced cockpit, when the next night's marts are synced, then changed rows are updated, gone rows deleted, and the new sync is the last one", async () => {
    await buildFirstNightMarts();
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    await rebuildMarts();
    // BO-2 reached 10 seated bookings; BO-1 left the marts, quarantined since.
    await insertMartRestaurants([
      { restaurantId: "BO-2", seatedBookingCount: 10, asOfDay: "2026-12-15" },
    ]);
    await insertMartCohort({ asOfDay: "2026-12-15", activatedCount: 1 });

    const result = await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect(result).toMatchObject({
      status: "synced",
      lastSync: { syncedAt: secondNight, asOfDay: "2026-12-15" },
    });
    const cockpit = await readCockpit();
    expect(cockpit.restaurants).toMatchObject([
      {
        restaurantId: "BO-2",
        seatedBookingCount: 10,
        activationState: "activated",
        daysSinceLive: 66,
      },
    ]);
    expect(cockpit.syncs).toHaveLength(2);
    expect(await readLastSync(database)).toEqual({
      syncedAt: secondNight,
      asOfDay: "2026-12-15",
    });
  });

  it("Given a synced cockpit, when a sync fails midway, then the cockpit still serves the previous sync, whole", async () => {
    await buildFirstNightMarts();
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    const before = await readCockpit();
    await rebuildMarts();
    // The restaurants copy first and succeed; the cohort breaks a constraint after them.
    await insertMartRestaurants([
      { restaurantId: "BO-1", seatedBookingCount: 13, asOfDay: "2026-12-15" },
      { restaurantId: "BO-3", seatedBookingCount: 0, asOfDay: "2026-12-15" },
    ]);
    await pool.query(
      `INSERT INTO analytics.cohort_activation
       VALUES ('2026-10-01', 2, 1, null, 0, false, '2026-12-15')`,
    );

    await expect(
      syncCockpit({ database, clock: createTestClock({ now: secondNight }) }),
    ).rejects.toThrow();

    expect(await readCockpit()).toEqual(before);
    expect(await readLastSync(database)).toEqual({
      syncedAt: firstNight,
      asOfDay: "2026-12-14",
    });
  });

  it("Given call list marts, when the cockpit is synced, then it holds the candidates, the reasons of each restaurant and its similar restaurants", async () => {
    await buildFirstNightMarts();
    await buildCallListMarts();

    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });

    const cockpit = await readCockpit();
    expect(cockpit.callListCandidates).toEqual([
      {
        restaurantId: "BO-2",
        accountManagerId: "AM-1",
        restaurantName: "Chez BO-2",
        area: "Lyon 1er",
        wentLiveOn: "2026-10-10",
        daysSinceLive: 65,
        activationState: "not_activated",
        isActivationProvisional: false,
        activationScore: 55,
        reasonCount: 2,
        commitmentEndsOn: "2027-01-01",
        daysLeftInCommitment: 18,
      },
    ]);
    expect(cockpit.reasons).toEqual([
      {
        restaurantId: "BO-2",
        reason: "booking_pace_below_trajectory",
        weight: 40,
        explanation: "booking_pace_below_trajectory",
        action: "Fix it",
        facts: { weight: 40 },
      },
      {
        restaurantId: "BO-2",
        reason: "no_menu",
        weight: 15,
        explanation: "no_menu",
        action: "Fix it",
        facts: { weight: 15 },
      },
    ]);
    expect(cockpit.similarRestaurants).toHaveLength(2);
  });

  it("Given blocked restaurants, when one goes live by the next night, then the next sync keeps the other, one day older, and drops it", async () => {
    await buildFirstNightMarts();
    await insertMartBlockedRestaurant({
      restaurantId: "BO-8",
      asOfDay: "2026-12-14",
    });
    await insertMartBlockedRestaurant({
      restaurantId: "BO-9",
      asOfDay: "2026-12-14",
    });
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });

    expect((await readCockpit()).blockedRestaurants).toEqual([
      {
        restaurantId: "BO-8",
        restaurantName: "Chez BO-8",
        city: "Nantes",
        signedOn: "2026-11-30",
        daysSinceSignature: 14,
        isMenuMissing: false,
        isBankDetailsMissing: true,
        isPhotosMissing: true,
      },
      expect.objectContaining({ restaurantId: "BO-9" }),
    ]);

    await rebuildMarts();
    await insertMartCohort({ asOfDay: "2026-12-15", activatedCount: 1 });
    await insertMartBlockedRestaurant({
      restaurantId: "BO-9",
      asOfDay: "2026-12-15",
    });
    await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect((await readCockpit()).blockedRestaurants).toEqual([
      expect.objectContaining({ restaurantId: "BO-9", daysSinceSignature: 15 }),
    ]);
  });

  it("Given a reason catalog mart, when the cockpit is synced, then it holds each reason's weight, and a weight changed in the settings file replaces it the next night", async () => {
    await buildFirstNightMarts();
    await insertMartReasonCatalog(10);
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    expect((await readCockpit()).reasonCatalog).toEqual([
      {
        reason: "booking_pace_below_trajectory",
        weight: 40,
        action: "Find the seated bookings still needed",
        computedBy: "dbt",
      },
      {
        reason: "no_follow_up_yet",
        weight: 10,
        action: "Call the restaurant",
        computedBy: "api",
      },
    ]);

    await pool.query("TRUNCATE analytics.activation_score_reason_catalog");
    await insertMartReasonCatalog(25);
    const result = await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect(result).toMatchObject({ status: "synced", changedRowCount: 1 });
    expect((await readCockpit()).reasonCatalog).toContainEqual(
      expect.objectContaining({ reason: "no_follow_up_yet", weight: 25 }),
    );
  });

  it("Given follow-ups recorded in the cockpit, when the next night's marts are synced, then they stay, even for a restaurant the marts no longer hold", async () => {
    await buildFirstNightMarts();
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    await database.insert(followUpsTable).values({
      restaurantId: "BO-1",
      accountManagerId: "AM-1",
      type: "call",
      outcome: "reached",
      note: "",
      followedUpAt: "2026-12-15T09:00:00Z",
    });
    await rebuildMarts();
    // BO-1 left the marts, quarantined since.
    await insertMartRestaurants([
      { restaurantId: "BO-2", seatedBookingCount: 5, asOfDay: "2026-12-15" },
    ]);
    await insertMartCohort({ asOfDay: "2026-12-15", activatedCount: 0 });

    await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect(
      (await database.select().from(followUpsTable)).map(
        ({ restaurantId }) => restaurantId,
      ),
    ).toEqual(["BO-1"]);
  });

  it("Given synced reasons, when a restaurant fixes one of them by the next night, then only that reason is deleted", async () => {
    await buildFirstNightMarts();
    await buildCallListMarts();
    await syncCockpit({
      database,
      clock: createTestClock({ now: firstNight }),
    });
    // The menu was published: only the reason of the same restaurant and code goes.
    await pool.query(
      "DELETE FROM analytics.activation_score_reasons WHERE reason = 'no_menu'",
    );

    const result = await syncCockpit({
      database,
      clock: createTestClock({ now: secondNight }),
    });

    expect(result).toMatchObject({ status: "synced", changedRowCount: 1 });
    expect(
      (await readCockpit()).reasons.map(({ restaurantId, reason }) => ({
        restaurantId,
        reason,
      })),
    ).toEqual([
      { restaurantId: "BO-2", reason: "booking_pace_below_trajectory" },
    ]);
  });

  it("Given no sync yet, when the last sync is read, then there is none", async () => {
    expect(await readLastSync(database)).toBeUndefined();
  });
});
