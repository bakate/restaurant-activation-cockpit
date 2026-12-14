import { simulateDays } from "@workspace/simulation/simulate-days";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { DrizzleImportBatchRepository } from "#src/modules/ingestion/infrastructure/persistence/drizzle-import-batch.repository";
import { backfill } from "#src/modules/ingestion/presentation/cli/backfill";
import * as schema from "#src/shared/infrastructure/database/schema";

// DATABASE_URL is the test database here (vitest.e2e.config.ts).
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const importBatchRepository = new DrizzleImportBatchRepository(
  drizzle(pool, { schema }),
);

const week = { seed: 42, from: "2026-03-26", to: "2026-04-01" } as const;

// What dbt reads: the distinct records of each source, and when each import batch arrived.
const countStoredRecordsBySource = async () => {
  const { rows } = await pool.query<{ source: string; count: number }>(
    "SELECT source, count(*)::int AS count FROM raw.import_records GROUP BY source ORDER BY source",
  );

  return Object.fromEntries(rows.map(({ source, count }) => [source, count]));
};

const distinctKeysOf = (records: ReadonlyArray<{ idempotencyKey: string }>) =>
  new Set(records.map(({ idempotencyKey }) => idempotencyKey)).size;

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await pool.query("TRUNCATE TABLE raw.import_records, raw.import_batches");
});

describe("Backfill into PostgreSQL", () => {
  it("Given an empty raw schema, when a week is backfilled, then each source's distinct records land once", async () => {
    const simulated = simulateDays(week);

    await backfill({ importBatchRepository, ...week });

    expect(await countStoredRecordsBySource()).toEqual({
      "back-office": distinctKeysOf(
        simulated.flatMap(({ records }) => records["back-office"]),
      ),
      bookings: distinctKeysOf(
        simulated.flatMap(({ records }) => records.bookings),
      ),
      crm: distinctKeysOf(simulated.flatMap(({ records }) => records.crm)),
    });
  });

  it("Given a backfilled week, when it is backfilled again, then the raw records are unchanged and every record is a duplicate", async () => {
    await backfill({ importBatchRepository, ...week });
    const storedBefore = await countStoredRecordsBySource();

    const rerun = await backfill({ importBatchRepository, ...week });

    expect(await countStoredRecordsBySource()).toEqual(storedBefore);
    for (const { sources } of rerun) {
      for (const { recordCount, duplicateCount } of sources) {
        expect(duplicateCount).toBe(recordCount);
      }
    }
  });

  it("Given a backfilled week, when the import batches are read, then each was received at 22:00 in Paris on its day", async () => {
    await backfill({ importBatchRepository, ...week });

    const { rows } = await pool.query<{ receivedAt: string }>(
      `SELECT DISTINCT to_char(received_at AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD"T"HH24:MI') AS "receivedAt"
       FROM raw.import_batches ORDER BY 1`,
    );

    expect(rows.map(({ receivedAt }) => receivedAt)).toEqual(
      simulateDays(week).map(({ day }) => `${day}T22:00`),
    );
  });
});
