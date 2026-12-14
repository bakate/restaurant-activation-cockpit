import { parseArgs } from "node:util";
import { backOfficeEventsPath } from "@workspace/ingestion-contract/back-office-event";
import { bookingsPath } from "@workspace/ingestion-contract/booking";
import { crmImportsPath } from "@workspace/ingestion-contract/crm-import";
import {
  type IngestionSource,
  importBatchResponseSchema,
} from "@workspace/ingestion-contract/import-batch";
import {
  assertNothingRejected,
  type DeliveredDay,
  deliverDay,
  type SendImport,
} from "@workspace/simulation/deliver-day";
import { simulateDay } from "@workspace/simulation/simulate-days";
import { z } from "zod";

const usage =
  "Usage: pnpm --filter generator simulate-day --seed <integer> --day <YYYY-MM-DD> [--api-url <url ending in /api>] [--dry-run]";

const optionsSchema = z.object({
  seed: z.coerce.number().int(),
  day: z.iso.date(),
  "api-url": z.url().default("http://localhost:3000/api"),
  "dry-run": z.boolean().default(false),
});

const pathBySource = {
  crm: crmImportsPath,
  "back-office": backOfficeEventsPath,
  bookings: bookingsPath,
} as const satisfies Record<IngestionSource, string>;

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

// The HTTP adapter: each import is a POST to its source's route, answered with its verdicts.
const createHttpSendImport =
  ({ apiUrl }: { readonly apiUrl: string }): SendImport =>
  async ({ source, records }) => {
    const response = await fetch(`${apiUrl}/${pathBySource[source]}`, {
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

    return importBatchResponseSchema.parse(body);
  };

const reportDay = ({ day, sources }: DeliveredDay): void => {
  for (const { source, importCount, ...counts } of sources) {
    process.stdout.write(
      importCount === 0
        ? `${source}: nothing to send on ${day}.\n`
        : `${source}: ${importCount} imports, ${counts.recordCount} records, ${counts.storedCount} stored, ${counts.duplicateCount} duplicates, ${counts.rejectedCount} rejected.\n`,
    );
  }
};

const run = async (): Promise<void> => {
  const options = parseOptions();
  const simulatedDay = simulateDay({ seed: options.seed, day: options.day });

  if (options["dry-run"]) {
    process.stdout.write(`${JSON.stringify(simulatedDay, null, 2)}\n`);
    return;
  }

  const deliveredDay = await deliverDay({
    simulatedDay,
    sendImport: createHttpSendImport({
      apiUrl: options["api-url"].replace(/\/$/, ""),
    }),
  });

  reportDay(deliveredDay);
  assertNothingRejected(deliveredDay);
};

void run().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
