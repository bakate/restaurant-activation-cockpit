import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { validateAppConfig } from "#src/config/app.config";
import { loadEnvFile } from "#src/config/load-env-file";
import { syncCockpit } from "#src/modules/reverse-etl/infrastructure/persistence/sync-cockpit";
import * as schema from "#src/shared/infrastructure/database/schema";
import { systemClock } from "#src/shared/infrastructure/system-clock";

loadEnvFile();

// Runs after `dbt build` in the nightly batch, straight against the database: the marts and the
// cockpit schema live in the same one, so no row leaves PostgreSQL.
const run = async (): Promise<void> => {
  // Validated as the API validates it: a rejected URL never shows in the error.
  const { DATABASE_URL } = validateAppConfig({
    // biome-ignore lint/style/noProcessEnv: a script that runs without Nest validates it itself.
    DATABASE_URL: process.env.DATABASE_URL,
  });
  const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });

  try {
    const { status, changedRowCount, lastSync } = await syncCockpit({
      database: drizzle(pool, { schema }),
      clock: systemClock,
    });
    const asOfDay = lastSync.asOfDay ?? "no day (empty marts)";

    process.stdout.write(
      status === "synced"
        ? `Synced the cockpit at ${lastSync.syncedAt}, as of ${asOfDay}: ${changedRowCount} rows changed.\n`
        : `Nothing changed since the last sync, at ${lastSync.syncedAt}, as of ${asOfDay}.\n`,
    );
  } finally {
    await pool.end();
  }
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `Sync failed, the cockpit keeps the last successful sync: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
