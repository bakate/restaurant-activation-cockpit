import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll } from "vitest";
import { DrizzleImportBatchRepository } from "#src/modules/ingestion/infrastructure/persistence/drizzle-import-batch.repository";
import { describeImportBatchRepositoryContract } from "#src/modules/ingestion/infrastructure/persistence/import-batch-repository.contract";
import * as schema from "#src/shared/infrastructure/database/schema";

// DATABASE_URL is the test database here (vitest.e2e.config.ts).
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

afterAll(async () => {
  await pool.end();
});

describeImportBatchRepositoryContract({
  adapter: "PostgreSQL",
  createRepository: async () => {
    await pool.query("TRUNCATE TABLE raw.import_records, raw.import_batches");

    return new DrizzleImportBatchRepository(drizzle(pool, { schema }));
  },
});
