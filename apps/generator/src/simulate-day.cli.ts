import { parseArgs } from "node:util";
import { backOfficeEventsPath } from "@workspace/ingestion-contract/back-office-event";
import { bookingsPath } from "@workspace/ingestion-contract/booking";
import { crmImportsPath } from "@workspace/ingestion-contract/crm-import";
import {
  type IngestionSource,
  importBatchResponseSchema,
} from "@workspace/ingestion-contract/import-batch";
import { z } from "zod";

import { simulateDay } from "./simulate-day";
import { splitIntoImports } from "./split-into-imports";

const usage =
  "Usage: pnpm --filter generator simulate-day --seed <integer> --day <YYYY-MM-DD> [--api-url <url ending in /api>] [--dry-run]";

const optionsSchema = z.object({
  seed: z.coerce.number().int(),
  day: z.iso.date(),
  "api-url": z.url().default("http://localhost:3000/api"),
  "dry-run": z.boolean().default(false),
});

const parseOptions = () => {
  const { values } = parseArgs({
    options: {
      seed: { type: "string" },
      day: { type: "string" },
      "api-url": { type: "string" },
      "dry-run": { type: "boolean" },
    },
  });
  const result = optionsSchema.safeParse(values);

  if (!result.success) {
    throw new Error(`${z.prettifyError(result.error)}\n${usage}`);
  }

  return result.data;
};

const run = async (): Promise<void> => {
  const options = parseOptions();
  const simulatedDay = simulateDay({ seed: options.seed, day: options.day });

  if (options["dry-run"]) {
    process.stdout.write(`${JSON.stringify(simulatedDay, null, 2)}\n`);
    return;
  }

  const apiUrl = options["api-url"].replace(/\/$/, "");
  // The CRM first, as the sources do in a day; ingestion does not depend on it (ADR 0003).
  const sources = [
    {
      source: "crm",
      path: crmImportsPath,
      records: simulatedDay.crmImport.records,
    },
    {
      source: "back-office",
      path: backOfficeEventsPath,
      records: simulatedDay.backOfficeEvents.records,
    },
    {
      source: "bookings",
      path: bookingsPath,
      records: simulatedDay.bookings.records,
    },
  ] as const satisfies ReadonlyArray<{
    readonly source: IngestionSource;
    readonly path: string;
    readonly records: ReadonlyArray<unknown>;
  }>;

  // One after another: the API rate-limits each caller, and a failure stops the run with the
  // remaining imports unsent. Running the same day again resends them all, safely.
  for (const { source, path, records } of sources) {
    const imports = splitIntoImports<unknown>(records);

    if (imports.length === 0) {
      process.stdout.write(`${source}: nothing to send on ${options.day}.\n`);
    }

    for (const importRecords of imports) {
      await sendImport({
        source,
        url: `${apiUrl}/${path}`,
        records: importRecords,
      });
    }
  }
};

const sendImport = async ({
  source,
  url,
  records,
}: {
  readonly source: IngestionSource;
  readonly url: string;
  readonly records: ReadonlyArray<unknown>;
}): Promise<void> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ records }),
  });
  const body: unknown = await response.json();

  if (!response.ok) {
    throw new Error(
      `The ${source} import was refused (${response.status}): ${JSON.stringify(body)}`,
    );
  }

  const { importBatch, records: verdicts } =
    importBatchResponseSchema.parse(body);
  const rejected = verdicts.filter(({ outcome }) => outcome === "rejected");

  process.stdout.write(
    `${source}: import batch ${importBatch.id}: ${importBatch.recordCount} records, ${importBatch.storedCount} stored, ${importBatch.duplicateCount} duplicates, ${importBatch.rejectedCount} rejected.\n`,
  );

  for (const { index, idempotencyKey, problem } of rejected) {
    process.stdout.write(
      `  record ${index} (${idempotencyKey ?? "no key"}): ${problem?.type ?? "rejected"}\n`,
    );
  }
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
