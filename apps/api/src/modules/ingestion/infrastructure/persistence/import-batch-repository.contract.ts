import { describe, expect, it } from "vitest";

import type {
  ImportBatchRepository,
  RecordToStore,
} from "#src/modules/ingestion/application/ports/import-batch-repository.port";

const receivedAt = Temporal.Instant.from("2027-03-02T06:00:00Z");

const record = ({
  key,
  payloadHash,
}: {
  readonly key: string;
  readonly payloadHash: string;
}): RecordToStore => ({
  idempotencyKey: key,
  payload: { crmAccountId: key },
  payloadHash,
});

// Every adapter of the port runs these scenarios, so the in-memory adapter the use case tests rely
// on cannot drift from the PostgreSQL one.
export const describeImportBatchRepositoryContract = ({
  adapter,
  createRepository,
}: {
  readonly adapter: string;
  readonly createRepository: () => Promise<ImportBatchRepository>;
}): void => {
  describe(`Import batch repository contract: ${adapter}`, () => {
    const storeCrm = (
      repository: ImportBatchRepository,
      records: ReadonlyArray<RecordToStore>,
    ) =>
      repository.store({
        source: "crm",
        receivedAt,
        recordCount: Math.max(records.length, 1),
        records,
      });

    it("Given new records, when a batch is stored, then no key is reported as existing", async () => {
      const repository = await createRepository();

      const result = await storeCrm(repository, [
        record({ key: "a", payloadHash: "hash-a" }),
        record({ key: "b", payloadHash: "hash-b" }),
      ]);

      expect(result.existingPayloadHashByKey).toEqual(new Map());
    });

    it("Given stored records, when they are stored again, then each key is reported with its stored hash, in a new import batch", async () => {
      const repository = await createRepository();
      const records = [
        record({ key: "a", payloadHash: "hash-a" }),
        record({ key: "b", payloadHash: "hash-b" }),
      ];
      const first = await storeCrm(repository, records);

      const second = await storeCrm(repository, records);

      expect(second.existingPayloadHashByKey).toEqual(
        new Map([
          ["a", "hash-a"],
          ["b", "hash-b"],
        ]),
      );
      expect(second.importBatchId).not.toBe(first.importBatchId);
    });

    it("Given a stored record, when its key is stored with another hash, then the stored hash is kept and reported every time", async () => {
      const repository = await createRepository();
      await storeCrm(repository, [record({ key: "a", payloadHash: "hash-1" })]);

      const second = await storeCrm(repository, [
        record({ key: "a", payloadHash: "hash-2" }),
      ]);
      const third = await storeCrm(repository, [
        record({ key: "a", payloadHash: "hash-2" }),
      ]);

      expect(second.existingPayloadHashByKey.get("a")).toBe("hash-1");
      expect(third.existingPayloadHashByKey.get("a")).toBe("hash-1");
    });

    it("Given a batch whose records were all invalid, when it is stored without records, then the import batch is still created", async () => {
      const repository = await createRepository();

      const result = await storeCrm(repository, []);

      expect(result.importBatchId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
      expect(result.existingPayloadHashByKey).toEqual(new Map());
    });
  });
};
