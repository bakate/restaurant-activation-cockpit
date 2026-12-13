import { describe, expect, it } from "vitest";

import { InMemoryImportBatchRepository } from "#src/modules/ingestion/infrastructure/persistence/in-memory-import-batch.repository";
import { createTestClock } from "#src/shared/application/testing/test-clock";
import {
  type IncomingRecord,
  type IngestedImportBatch,
  IngestImportBatchUseCase,
} from "./ingest-import-batch.use-case";

const receivedAt = Temporal.Instant.from("2027-03-02T06:00:00Z");

const signature = ({
  key,
  restaurantName = "Le Zinc du Port",
}: {
  readonly key: string;
  readonly restaurantName?: string;
}): IncomingRecord => ({
  status: "valid",
  idempotencyKey: key,
  payload: { crmAccountId: key, restaurantName, signedOn: "2027-03-02" },
});

const invalidRecord: IncomingRecord = { status: "invalid" };

const verdictsOf = ({ records }: IngestedImportBatch<IncomingRecord>) =>
  records.map(({ verdict }) => verdict);

const createSystemUnderTest = () => {
  const ingestImportBatch = new IngestImportBatchUseCase({
    importBatchRepository: new InMemoryImportBatchRepository(),
    clock: createTestClock({ now: receivedAt }),
  });

  return {
    importCrm: (records: ReadonlyArray<IncomingRecord>) =>
      ingestImportBatch.execute({ source: "crm", records }),
  };
};

describe("Ingest an import batch: each record is stored, a duplicate or rejected", () => {
  it("Given new records, when a CRM import is ingested, then an import batch counts them and every record is stored", async () => {
    const system = createSystemUnderTest();

    const result = await system.importCrm([
      signature({ key: "a" }),
      signature({ key: "b" }),
    ]);

    expect(result.importBatch).toMatchObject({ source: "crm", recordCount: 2 });
    // A Temporal instant has no enumerable field: compare it, never match it structurally.
    expect(result.importBatch.receivedAt.equals(receivedAt)).toBe(true);
    expect(verdictsOf(result)).toEqual([
      { outcome: "stored" },
      { outcome: "stored" },
    ]);
  });

  it("Given an ingested CRM import, when it is replayed, then a new import batch reports each record a duplicate", async () => {
    const system = createSystemUnderTest();
    const records = [signature({ key: "a" }), signature({ key: "b" })];
    const first = await system.importCrm(records);

    const replay = await system.importCrm(records);

    expect(verdictsOf(replay)).toEqual([
      { outcome: "duplicate" },
      { outcome: "duplicate" },
    ]);
    expect(replay.importBatch.id).not.toBe(first.importBatch.id);
  });

  it("Given a stored record, when its key comes back with another payload, then the record is rejected and the stored payload is kept", async () => {
    const system = createSystemUnderTest();
    await system.importCrm([signature({ key: "a" })]);

    const conflict = await system.importCrm([
      signature({ key: "a", restaurantName: "La Table des Arts" }),
    ]);
    const replayOfTheOriginal = await system.importCrm([
      signature({ key: "a" }),
    ]);

    expect(verdictsOf(conflict)).toEqual([
      { outcome: "rejected", reason: "IDEMPOTENCY_KEY_CONFLICT" },
    ]);
    expect(verdictsOf(replayOfTheOriginal)).toEqual([{ outcome: "duplicate" }]);
  });

  it("Given the same payload in another key order, when it is replayed, then it is a duplicate", async () => {
    const system = createSystemUnderTest();
    await system.importCrm([
      {
        status: "valid",
        idempotencyKey: "a",
        payload: { restaurantName: "Le Zinc", city: "Lyon" },
      },
    ]);

    const result = await system.importCrm([
      {
        status: "valid",
        idempotencyKey: "a",
        payload: { city: "Lyon", restaurantName: "Le Zinc" },
      },
    ]);

    expect(verdictsOf(result)).toEqual([{ outcome: "duplicate" }]);
  });

  it("Given an invalid record among valid ones, when the batch is ingested, then only the invalid record is rejected and nothing is stored for it", async () => {
    const system = createSystemUnderTest();

    const result = await system.importCrm([
      signature({ key: "a" }),
      invalidRecord,
      signature({ key: "b" }),
    ]);
    const correctedRecord = await system.importCrm([signature({ key: "c" })]);

    expect(result.importBatch.recordCount).toBe(3);
    expect(verdictsOf(result)).toEqual([
      { outcome: "stored" },
      { outcome: "rejected", reason: "INVALID_RECORD" },
      { outcome: "stored" },
    ]);
    expect(verdictsOf(correctedRecord)).toEqual([{ outcome: "stored" }]);
  });

  it("Given a key repeated inside one batch, when it is ingested, then the first is stored, an identical repeat is a duplicate and a different one is rejected", async () => {
    const system = createSystemUnderTest();

    const result = await system.importCrm([
      signature({ key: "a" }),
      signature({ key: "a" }),
      signature({ key: "a", restaurantName: "La Table des Arts" }),
    ]);

    expect(verdictsOf(result)).toEqual([
      { outcome: "stored" },
      { outcome: "duplicate" },
      { outcome: "rejected", reason: "IDEMPOTENCY_KEY_CONFLICT" },
    ]);
  });

  it("Given records carrying the caller's own data, when they are ingested, then each comes back with its verdict, in the order received", async () => {
    const ingestImportBatch = new IngestImportBatchUseCase({
      importBatchRepository: new InMemoryImportBatchRepository(),
      clock: createTestClock({ now: receivedAt }),
    });

    const result = await ingestImportBatch.execute({
      source: "crm",
      records: [
        { ...invalidRecord, line: 1 },
        { ...signature({ key: "a" }), line: 2 },
      ],
    });

    expect(
      result.records.map(({ record, verdict }) => [
        record.line,
        verdict.outcome,
      ]),
    ).toEqual([
      [1, "rejected"],
      [2, "stored"],
    ]);
  });
});
