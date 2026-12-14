import { simulateDays } from "@workspace/simulation/simulate-days";
import { describe, expect, it } from "vitest";

import type { ImportBatchRepository } from "#src/modules/ingestion/application/ports/import-batch-repository.port";
import { InMemoryImportBatchRepository } from "#src/modules/ingestion/infrastructure/persistence/in-memory-import-batch.repository";
import { backfill } from "./backfill";

// March 2026: Paris moves to summer time on the 29th.
const march2026 = { seed: 42, from: "2026-03-01", to: "2026-03-31" } as const;

const totalOf = (
  backfilledDays: Awaited<ReturnType<typeof backfill>>,
  count: "recordCount" | "storedCount" | "duplicateCount" | "rejectedCount",
): number =>
  backfilledDays
    .flatMap(({ sources }) => sources)
    .reduce((sum, source) => sum + source[count], 0);

// Records the instant each import batch was received at, then stores it in memory.
const createRecordingRepository = () => {
  const repository = new InMemoryImportBatchRepository();
  const receivedAts: Array<Temporal.Instant> = [];
  const recordingRepository: ImportBatchRepository = {
    store: (params) => {
      receivedAts.push(params.receivedAt);
      return repository.store(params);
    },
  };

  return { repository: recordingRepository, receivedAts };
};

describe("Backfill: the simulated days ingested as the nightly batch would have", () => {
  it("Given an empty raw schema, when a month is backfilled, then every simulated record is ingested and none is rejected", async () => {
    const simulatedRecordCount = simulateDays(march2026).reduce(
      (sum, { records }) =>
        sum +
        records.crm.length +
        records["back-office"].length +
        records.bookings.length,
      0,
    );

    const backfilledDays = await backfill({
      importBatchRepository: new InMemoryImportBatchRepository(),
      ...march2026,
    });

    expect(backfilledDays.map(({ day }) => day)).toEqual(
      simulateDays(march2026).map(({ day }) => day),
    );
    expect(totalOf(backfilledDays, "recordCount")).toBe(simulatedRecordCount);
    // Records sent twice on a day come back as duplicates, and late no-shows are still on time.
    expect(totalOf(backfilledDays, "storedCount")).toBeGreaterThan(0);
    expect(totalOf(backfilledDays, "rejectedCount")).toBe(0);
  });

  it("Given a backfilled month, when it is backfilled again, then nothing new is stored and nothing is rejected", async () => {
    const importBatchRepository = new InMemoryImportBatchRepository();
    await backfill({ importBatchRepository, ...march2026 });

    const rerun = await backfill({ importBatchRepository, ...march2026 });

    expect(totalOf(rerun, "storedCount")).toBe(0);
    expect(totalOf(rerun, "rejectedCount")).toBe(0);
    expect(totalOf(rerun, "duplicateCount")).toBe(
      totalOf(rerun, "recordCount"),
    );
  });

  it("Given a month across the change to summer time, when it is backfilled, then each day's imports are received at 22:00 in Paris on that day", async () => {
    const { repository, receivedAts } = createRecordingRepository();

    await backfill({ importBatchRepository: repository, ...march2026 });

    const receptions = new Set(
      receivedAts.map((receivedAt) =>
        receivedAt.toZonedDateTimeISO("Europe/Paris").toString(),
      ),
    );
    expect(receptions).toEqual(
      new Set(
        simulateDays(march2026).map(
          ({ day }) =>
            `${day}T22:00:00${day >= "2026-03-29" ? "+02:00" : "+01:00"}[Europe/Paris]`,
        ),
      ),
    );
  });
});
