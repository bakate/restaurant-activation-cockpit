import type {
  ImportBatchResponse,
  IngestionSource,
} from "@workspace/ingestion-contract/import-batch";
import { maximumRecordsPerImport } from "@workspace/ingestion-contract/import-batch";
import { describe, expect, it } from "vitest";

import {
  assertNothingRejected,
  type DeliveredDay,
  deliverDay,
  type SendImport,
} from "./deliver-day";
import type { SimulatedDay, SimulatedRecords } from "./simulate-days";

const recordsNumbered = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    idempotencyKey: `key-${index}`,
  }));

const simulatedDayWith = (
  counts: Partial<Record<IngestionSource, number>>,
): SimulatedDay => ({
  day: "2027-03-02",
  // The adapter never reads a record: numbered keys stand in for any source's records.
  records: {
    crm: recordsNumbered(counts.crm ?? 0),
    "back-office": recordsNumbered(counts["back-office"] ?? 0),
    bookings: recordsNumbered(counts.bookings ?? 0),
  } as unknown as SimulatedRecords,
});

// Answers each import as the API would, storing every record but the keys told to reject.
const createRecordingSendImport = ({
  rejectedKeys = new Set<string>(),
}: {
  readonly rejectedKeys?: ReadonlySet<string>;
} = {}) => {
  const sentImports: Array<{
    readonly source: IngestionSource;
    readonly records: ReadonlyArray<unknown>;
  }> = [];
  const sendImport: SendImport = async ({ source, records }) => {
    sentImports.push({ source, records });
    const verdicts = records.map((record, index) => {
      const { idempotencyKey } = record as { readonly idempotencyKey: string };

      return rejectedKeys.has(idempotencyKey)
        ? {
            index,
            idempotencyKey,
            outcome: "rejected" as const,
            problem: {
              type: "idempotency-key-conflict",
              title: "Conflict",
              status: 409,
              detail: "",
            },
          }
        : { index, idempotencyKey, outcome: "stored" as const };
    });
    const countOf = (outcome: string) =>
      verdicts.filter((verdict) => verdict.outcome === outcome).length;

    return {
      importBatch: {
        id: "00000000-0000-4000-8000-000000000000",
        source,
        receivedAt: "2027-03-02T21:00:00.000Z",
        recordCount: records.length,
        storedCount: countOf("stored"),
        duplicateCount: 0,
        rejectedCount: countOf("rejected"),
      },
      records: verdicts,
    } satisfies ImportBatchResponse;
  };

  return { sendImport, sentImports };
};

describe("Deliver a simulated day: source after source, as imports of at most 200 records", () => {
  it("Given records of every source, when the day is delivered, then the CRM goes first, then the back-office, then the bookings", async () => {
    const { sendImport, sentImports } = createRecordingSendImport();

    await deliverDay({
      simulatedDay: simulatedDayWith({ bookings: 3, "back-office": 2, crm: 1 }),
      sendImport,
    });

    expect(sentImports.map(({ source }) => source)).toEqual([
      "crm",
      "back-office",
      "bookings",
    ]);
  });

  it("Given more records than one import allows, when the day is delivered, then every import is full but the last, and no record is lost or reordered", async () => {
    const { sendImport, sentImports } = createRecordingSendImport();
    const bookings = maximumRecordsPerImport * 2 + 1;

    const delivered = await deliverDay({
      simulatedDay: simulatedDayWith({ bookings }),
      sendImport,
    });

    expect(sentImports.map(({ records }) => records.length)).toEqual([
      maximumRecordsPerImport,
      maximumRecordsPerImport,
      1,
    ]);
    expect(sentImports.flatMap(({ records }) => records)).toEqual(
      recordsNumbered(bookings),
    );
    expect(
      delivered.sources.find(({ source }) => source === "bookings"),
    ).toMatchObject({
      importCount: 3,
      recordCount: bookings,
      storedCount: bookings,
    });
  });

  it("Given a source without records, when the day is delivered, then no import is sent for it, and it is reported empty", async () => {
    const { sendImport, sentImports } = createRecordingSendImport();

    const delivered = await deliverDay({
      simulatedDay: simulatedDayWith({ crm: 8 }),
      sendImport,
    });

    expect(sentImports).toHaveLength(1);
    expect(
      delivered.sources.find(({ source }) => source === "bookings"),
    ).toEqual({
      source: "bookings",
      importCount: 0,
      recordCount: 0,
      storedCount: 0,
      duplicateCount: 0,
      rejectedCount: 0,
      rejectedRecords: [],
    });
  });

  it("Given a failed import, when the day is delivered, then the delivery stops and the remaining imports are unsent", async () => {
    const sentSources: Array<IngestionSource> = [];
    const sendImport: SendImport = async ({ source }) => {
      sentSources.push(source);
      throw new Error("The API is unreachable.");
    };

    await expect(
      deliverDay({
        simulatedDay: simulatedDayWith({ crm: 1, bookings: 1 }),
        sendImport,
      }),
    ).rejects.toThrow("The API is unreachable.");
    expect(sentSources).toEqual(["crm"]);
  });
});

describe("A delivered day with a rejected record fails the run", () => {
  it("Given no rejected record, when the day is checked, then the run goes on", async () => {
    const { sendImport } = createRecordingSendImport();
    const delivered = await deliverDay({
      simulatedDay: simulatedDayWith({ crm: 2, bookings: 2 }),
      sendImport,
    });

    expect(() => assertNothingRejected(delivered)).not.toThrow();
  });

  it("Given a rejected record, when the day is checked, then the run fails, naming the record and the reset to do", async () => {
    const { sendImport } = createRecordingSendImport({
      rejectedKeys: new Set(["key-1"]),
    });
    const delivered: DeliveredDay = await deliverDay({
      simulatedDay: simulatedDayWith({ bookings: 2 }),
      sendImport,
    });

    expect(() => assertNothingRejected(delivered)).toThrow(
      /1 records were rejected on 2027-03-02.*Reset it and backfill again.*bookings key-1: idempotency-key-conflict/s,
    );
  });
});
