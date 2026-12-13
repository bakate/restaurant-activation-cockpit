import { parseArgs } from "node:util";
import {
  type CrmSignatureRecord,
  crmImportsPath,
  importBatchResponseSchema,
} from "@workspace/ingestion-contract/crm-import";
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
  const { crmImport } = simulateDay({ seed: options.seed, day: options.day });

  if (options["dry-run"]) {
    process.stdout.write(`${JSON.stringify(crmImport, null, 2)}\n`);
    return;
  }

  const url = `${options["api-url"].replace(/\/$/, "")}/${crmImportsPath}`;
  const imports = splitIntoImports(crmImport.records);

  if (imports.length === 0) {
    process.stdout.write(
      `No restaurant signed on ${options.day}: nothing to send.\n`,
    );
  }

  // One after another: the API rate-limits each caller, and a failure stops the run with the
  // remaining imports unsent. Running the same day again resends them all, safely.
  for (const records of imports) {
    await sendImport({ url, records });
  }
};

const sendImport = async ({
  url,
  records,
}: {
  readonly url: string;
  readonly records: ReadonlyArray<CrmSignatureRecord>;
}): Promise<void> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ records }),
  });
  const body: unknown = await response.json();

  if (!response.ok) {
    throw new Error(
      `The CRM import was refused (${response.status}): ${JSON.stringify(body)}`,
    );
  }

  const { importBatch, records: verdicts } =
    importBatchResponseSchema.parse(body);
  const rejected = verdicts.filter(({ outcome }) => outcome === "rejected");

  process.stdout.write(
    `Import batch ${importBatch.id}: ${importBatch.recordCount} records, ${importBatch.storedCount} stored, ${importBatch.duplicateCount} duplicates, ${importBatch.rejectedCount} rejected.\n`,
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
