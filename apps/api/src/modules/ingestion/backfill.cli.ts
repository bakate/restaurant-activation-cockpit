import { parseArgs } from "node:util";
import {
  assertNothingRejected,
  type DeliveredDay,
} from "@workspace/simulation/deliver-day";
import { firstSignatureDay } from "@workspace/simulation/simulate-days";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";

import { validateAppConfig } from "#src/config/app.config";
import { loadEnvFile } from "#src/config/load-env-file";
import { DrizzleImportBatchRepository } from "#src/modules/ingestion/infrastructure/persistence/drizzle-import-batch.repository";
import * as schema from "#src/shared/infrastructure/database/schema";
import { backfill } from "./presentation/cli/backfill";

loadEnvFile();

const usage = `Usage: pnpm --filter api backfill --seed <integer> [--from <YYYY-MM-DD>, default ${firstSignatureDay}] --to <YYYY-MM-DD>`;

const optionsSchema = z
  .object({
    seed: z.coerce.number().int(),
    // The history starts with the first signature: an earlier day sends nothing.
    from: z.iso
      .date()
      .default(firstSignatureDay)
      .refine((from) => from >= firstSignatureDay, {
        error: `The history starts on ${firstSignatureDay}`,
      }),
    to: z.iso.date(),
  })
  .refine(({ from, to }) => from <= to, {
    error: "--from must not be after --to",
    path: ["to"],
  });

const parseOptions = () => {
  const { values } = parseArgs({
    options: {
      seed: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
    },
  });
  const result = optionsSchema.safeParse(values);

  if (!result.success) {
    throw new Error(`${z.prettifyError(result.error)}\n${usage}`);
  }

  return result.data;
};

const reportDay = ({ day, sources }: DeliveredDay): void => {
  const counts = sources
    .map(
      ({ source, recordCount, storedCount, duplicateCount, rejectedCount }) =>
        `${source} ${recordCount} (${storedCount} stored, ${duplicateCount} duplicates, ${rejectedCount} rejected)`,
    )
    .join(", ");

  process.stdout.write(`${day}: ${counts}\n`);
};

// Writes straight to the database, with the API's own use case: the API need not be awake, and a
// year of history does not go through its rate limit.
const run = async (): Promise<void> => {
  const options = parseOptions();
  // Validated as the API validates it: a rejected URL never shows in the error.
  const { DATABASE_URL } = validateAppConfig({
    // biome-ignore lint/style/noProcessEnv: a script that runs without Nest validates it itself.
    DATABASE_URL: process.env.DATABASE_URL,
  });
  const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });

  try {
    const backfilledDays = await backfill({
      importBatchRepository: new DrizzleImportBatchRepository(
        drizzle(pool, { schema }),
      ),
      ...options,
      // A day with a rejected record stops the backfill there.
      onDayBackfilled: (deliveredDay) => {
        reportDay(deliveredDay);
        assertNothingRejected(deliveredDay);
      },
    });

    process.stdout.write(
      `Backfilled ${backfilledDays.length} days, from ${options.from} to ${options.to}, seed ${options.seed}.\n`,
    );
  } finally {
    await pool.end();
  }
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
