import {
  type ImportBatchResponse,
  type IngestionSource,
  ingestionSources,
} from "@workspace/ingestion-contract/import-batch";

import type { SimulatedDay } from "./simulate-days";
import { splitIntoImports } from "./split-into-imports";

// The port a simulated day is delivered through: the API over HTTP for the nightly batch, the
// ingestion use case in process for the backfill. Either answers each import as the API does.
export type SendImport = (params: {
  readonly source: IngestionSource;
  readonly records: ReadonlyArray<unknown>;
}) => Promise<ImportBatchResponse>;

export type RejectedRecord = {
  readonly idempotencyKey: string | null;
  readonly problemType: string;
};

export type DeliveredSource = {
  readonly source: IngestionSource;
  readonly importCount: number;
  readonly recordCount: number;
  readonly storedCount: number;
  readonly duplicateCount: number;
  readonly rejectedCount: number;
  readonly rejectedRecords: ReadonlyArray<RejectedRecord>;
};

export type DeliveredDay = {
  readonly day: string;
  readonly sources: ReadonlyArray<DeliveredSource>;
};

type BatchCount =
  | "recordCount"
  | "storedCount"
  | "duplicateCount"
  | "rejectedCount";

const summarize = ({
  source,
  responses,
}: {
  readonly source: IngestionSource;
  readonly responses: ReadonlyArray<ImportBatchResponse>;
}): DeliveredSource => {
  const total = (count: BatchCount): number =>
    responses.reduce((sum, { importBatch }) => sum + importBatch[count], 0);

  return {
    source,
    importCount: responses.length,
    recordCount: total("recordCount"),
    storedCount: total("storedCount"),
    duplicateCount: total("duplicateCount"),
    rejectedCount: total("rejectedCount"),
    rejectedRecords: responses.flatMap(({ records }) =>
      records.flatMap(({ outcome, idempotencyKey, problem }) =>
        outcome === "rejected"
          ? [{ idempotencyKey, problemType: problem?.type ?? "rejected" }]
          : [],
      ),
    ),
  };
};

// Sends one simulated day, source after source, the CRM first as the sources do in a day
// (ingestion does not depend on it, ADR 0003), each as imports of at most 200 records, one after
// another. A failed import stops the delivery: every record keeps its idempotency key, so
// delivering the same day again is safe, and what was stored comes back as duplicates.
export const deliverDay = async ({
  simulatedDay,
  sendImport,
}: {
  readonly simulatedDay: SimulatedDay;
  readonly sendImport: SendImport;
}): Promise<DeliveredDay> => {
  const sources: Array<DeliveredSource> = [];

  for (const source of ingestionSources) {
    const responses: Array<ImportBatchResponse> = [];

    for (const records of splitIntoImports<unknown>(
      simulatedDay.records[source],
    )) {
      responses.push(await sendImport({ source, records }));
    }

    sources.push(summarize({ source, responses }));
  }

  return { day: simulatedDay.day, sources };
};

// The generator never sends an invalid record, so a rejection is an idempotency key conflict: the
// stored history was made by another version of the generator. The run fails, which raises the
// nightly batch's alert; the fix is to reset the raw schema and backfill again (README).
export const assertNothingRejected = ({ day, sources }: DeliveredDay): void => {
  const rejectedRecords = sources.flatMap(({ source, rejectedRecords }) =>
    rejectedRecords.map((record) => ({ source, ...record })),
  );

  if (rejectedRecords.length === 0) {
    return;
  }

  const details = rejectedRecords
    .map(
      ({ source, idempotencyKey, problemType }) =>
        `  ${source} ${idempotencyKey ?? "(no key)"}: ${problemType}`,
    )
    .join("\n");

  throw new Error(
    `${rejectedRecords.length} records were rejected on ${day}: the raw schema holds another history. Reset it and backfill again (README).\n${details}`,
  );
};
