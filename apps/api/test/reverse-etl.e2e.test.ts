import { asc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  syncsTable,
  thresholdValidationsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import {
  readLastSync,
  syncCockpit,
} from "#src/modules/reverse-etl/infrastructure/persistence/sync-cockpit";
import { createTestClock } from "#src/shared/application/testing/test-clock";
import * as schema from "#src/shared/infrastructure/database/schema";

// DATABASE_URL is the test database here (vitest.e2e.config.ts).
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

const firstNight = Temporal.Instant.from("2026-12-14T20:30:00Z");
const secondNight = Temporal.Instant.from("2026-12-15T20:30:00Z");

// The marts as dbt builds them (dbt/models/marts): nullable columns, counts as bigint.
const createMarts = async (): Promise<void> => {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS analytics;
    DROP TABLE IF EXISTS analytics.restaurant_activation, analytics.cohort_activation,
      analytics.threshold_validation, analytics.quarantine_counts;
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

const rebuildMarts = async (): Promise<void> => {
  await pool.query(`
    TRUNCATE analytics.restaurant_activation, analytics.cohort_activation,
      analytics.threshold_validation, analytics.quarantine_counts
  `);
};

const readCockpit = async () => ({
  restaurants: await database
    .select()
    .from(restaurantActivationsTable)
    .orderBy(asc(restaurantActivationsTable.restaurantId)),
  cohorts: await database.select().from(cohortActivationsTable),
  thresholdValidations: await database.select().from(thresholdValidationsTable),
  quarantineCounts: await database.select().from(quarantineCountsTable),
  syncs: await database.select().from(syncsTable),
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await createMarts();
  await pool.query(`
    TRUNCATE cockpit.restaurant_activations, cockpit.cohort_activations,
      cockpit.threshold_validations, cockpit.quarantine_counts, cockpit.syncs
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

  it("Given no sync yet, when the last sync is read, then there is none", async () => {
    expect(await readLastSync(database)).toBeUndefined();
  });
});
