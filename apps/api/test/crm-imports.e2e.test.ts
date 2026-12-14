import type {
  CrmCancellationRecord,
  CrmSignatureRecord,
} from "@workspace/ingestion-contract/crm-import";
import {
  maximumImportBodyBytes,
  maximumRecordsPerImport,
} from "@workspace/ingestion-contract/import-batch";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ingestionProblems } from "#src/modules/ingestion/presentation/http/ingestion-problems";
import {
  PROBLEM_JSON_MEDIA_TYPE,
  requestProblems,
} from "#src/shared/presentation/problem-details";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

const signedRestaurant = (
  crmAccountId: string,
  overrides: Partial<CrmSignatureRecord> = {},
): CrmSignatureRecord => ({
  idempotencyKey: `crm-signature:${crmAccountId}`,
  type: "contract-signed",
  crmAccountId,
  backOfficeRestaurantId: `BO-${crmAccountId}`,
  restaurantName: "Le Comptoir du Marché",
  city: "Lyon",
  postalCode: "69002",
  country: "FR",
  signedOn: "2027-03-02",
  accountManagerId: "account-manager-03",
  ...overrides,
});

const cancelledContract = (
  crmAccountId: string,
  overrides: Partial<CrmCancellationRecord> = {},
): CrmCancellationRecord => ({
  idempotencyKey: `crm-cancellation:${crmAccountId}`,
  type: "contract-cancelled",
  crmAccountId,
  cancelledOn: "2027-06-02",
  ...overrides,
});

// The largest record the contract accepts: every field at its maximum length, in a character
// JSON escapes into six bytes.
const largestValidRecord = (index: number): CrmSignatureRecord => {
  const escapedText = (length: number) => "\u0001".repeat(length);
  const key = `${index}:`.padEnd(200, "k");

  return {
    idempotencyKey: key,
    type: "contract-signed",
    crmAccountId: `${index}${escapedText(63)}`.slice(0, 64),
    backOfficeRestaurantId: escapedText(64),
    restaurantName: escapedText(200),
    city: escapedText(100),
    postalCode: "75011",
    country: "FR",
    signedOn: "2027-03-02",
    accountManagerId: escapedText(64),
  };
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("CRM import HTTP API", () => {
  let system: SystemUnderTest;

  beforeEach(async () => {
    system = await createSystemUnderTest();
  });

  afterEach(async () => {
    await system.close();
  });

  it("Given a first CRM import, when it is sent, then an import batch counts its records and every record lands in the raw schema", async () => {
    const records = [signedRestaurant("CRM-A"), signedRestaurant("CRM-B")];

    const response = await system.importCrm(records);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      id: expect.stringMatching(uuidPattern),
      source: "crm",
      recordCount: 2,
      storedCount: 2,
      duplicateCount: 0,
      rejectedCount: 0,
    });
    expect(response.body.records).toEqual([
      { index: 0, idempotencyKey: "crm-signature:CRM-A", outcome: "stored" },
      { index: 1, idempotencyKey: "crm-signature:CRM-B", outcome: "stored" },
    ]);
    expect(await system.storedCrmRecords()).toEqual(
      records.map(({ idempotencyKey, ...payload }) => ({
        idempotencyKey,
        payload,
      })),
    );
  });

  it("Given an ingested CRM import, when it is replayed, then no record is added and the duplicates are reported", async () => {
    const records = [signedRestaurant("CRM-A"), signedRestaurant("CRM-B")];
    await system.importCrm(records);
    const storedBefore = await system.storedCrmRecords();

    const response = await system.importCrm(records);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      recordCount: 2,
      storedCount: 0,
      duplicateCount: 2,
      rejectedCount: 0,
    });
    expect(
      response.body.records.map(({ outcome }: { outcome: string }) => outcome),
    ).toEqual(["duplicate", "duplicate"]);
    expect(await system.storedCrmRecords()).toEqual(storedBefore);
    expect(await system.countImportBatches()).toBe(2);
  });

  it("Given a stored record, when its idempotency key comes back with another payload, then the record is rejected with a conflict problem and the stored record is kept", async () => {
    await system.importCrm([signedRestaurant("CRM-A")]);
    const storedBefore = await system.storedCrmRecords();

    const response = await system.importCrm([
      signedRestaurant("CRM-A", { restaurantName: "La Table des Arts" }),
      signedRestaurant("CRM-B"),
    ]);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      storedCount: 1,
      rejectedCount: 1,
    });
    expect(response.body.records[0]).toEqual({
      index: 0,
      idempotencyKey: "crm-signature:CRM-A",
      outcome: "rejected",
      problem: expect.objectContaining({
        type: ingestionProblems.idempotencyKeyConflict.type,
        status: 409,
      }),
    });
    expect(await system.storedCrmRecords()).toEqual([
      ...storedBefore,
      expect.objectContaining({ idempotencyKey: "crm-signature:CRM-B" }),
    ]);
  });

  it("Given an invalid record among valid ones, when the CRM import is sent, then only that record is rejected, with Problem Details naming its fields", async () => {
    const response = await system.importCrm([
      signedRestaurant("CRM-A"),
      { ...signedRestaurant("CRM-B"), country: "BE", signedOn: "02/03/2027" },
      signedRestaurant("CRM-C"),
    ]);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      recordCount: 3,
      storedCount: 2,
      rejectedCount: 1,
    });
    expect(response.body.records[1]).toEqual({
      index: 1,
      idempotencyKey: "crm-signature:CRM-B",
      outcome: "rejected",
      problem: {
        type: ingestionProblems.invalidRecord.type,
        title: ingestionProblems.invalidRecord.title,
        status: 422,
        detail: expect.any(String),
        errors: expect.arrayContaining([
          expect.objectContaining({
            pointer: "/records/1/country",
            code: "invalid_value",
          }),
          expect.objectContaining({
            pointer: "/records/1/signedOn",
            code: "invalid_format",
          }),
        ]),
      },
    });
    expect(
      (await system.storedCrmRecords()).map(
        ({ idempotencyKey }) => idempotencyKey,
      ),
    ).toEqual(["crm-signature:CRM-A", "crm-signature:CRM-C"]);
  });

  it("Given records without a known restaurant, when the CRM import is sent, then they are stored as received: matching happens in dbt", async () => {
    const response = await system.importCrm([
      signedRestaurant("CRM-A", { backOfficeRestaurantId: null }),
      signedRestaurant("CRM-B", { backOfficeRestaurantId: "BO-UNKNOWN" }),
    ]);

    expect(response.body.importBatch).toMatchObject({ storedCount: 2 });
  });

  it("Given a signature and a contract cancellation in one CRM import, when it is sent, then both land in the raw schema", async () => {
    const records = [signedRestaurant("CRM-A"), cancelledContract("CRM-B")];

    const response = await system.importCrm(records);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      recordCount: 2,
      storedCount: 2,
    });
    expect(await system.storedCrmRecords()).toEqual(
      records
        .toSorted((left, right) =>
          left.idempotencyKey < right.idempotencyKey ? -1 : 1,
        )
        .map(({ idempotencyKey, ...payload }) => ({
          idempotencyKey,
          payload,
        })),
    );
  });

  it("Given a contract cancellation whose signature has not arrived, when it is sent, then it is stored: matching happens in dbt", async () => {
    const response = await system.importCrm([cancelledContract("CRM-LATE")]);

    expect(response.body.importBatch).toMatchObject({ storedCount: 1 });
  });

  it.each([
    {
      case: "without a cancellation date",
      record: (({ cancelledOn: _, ...rest }) => rest)(
        cancelledContract("CRM-B"),
      ),
      pointer: "/records/1/cancelledOn",
    },
    {
      case: "without a CRM account",
      record: (({ crmAccountId: _, ...rest }) => rest)(
        cancelledContract("CRM-B"),
      ),
      pointer: "/records/1/crmAccountId",
    },
    {
      case: "with a field the contract does not know",
      record: { ...cancelledContract("CRM-B"), reason: "too expensive" },
      pointer: "/records/1/reason",
    },
  ])(
    "Given a contract cancellation $case, when the CRM import is sent, then only that record is rejected",
    async ({ record, pointer }) => {
      const response = await system.importCrm([
        signedRestaurant("CRM-A"),
        record,
      ]);

      expect(response.body.importBatch).toMatchObject({
        storedCount: 1,
        rejectedCount: 1,
      });
      expect(response.body.records[1]).toMatchObject({
        idempotencyKey: "crm-cancellation:CRM-B",
        outcome: "rejected",
        problem: {
          type: ingestionProblems.invalidRecord.type,
          errors: expect.arrayContaining([
            expect.objectContaining({ pointer }),
          ]),
        },
      });
    },
  );

  it("Given a stored contract cancellation, when it is sent again, then it is a duplicate; with another date, it is rejected and the stored one is kept", async () => {
    await system.importCrm([cancelledContract("CRM-A")]);
    const storedBefore = await system.storedCrmRecords();

    const response = await system.importCrm([
      cancelledContract("CRM-A"),
      cancelledContract("CRM-A", { cancelledOn: "2027-07-02" }),
    ]);

    expect(
      response.body.records.map(({ outcome }: { outcome: string }) => outcome),
    ).toEqual(["duplicate", "rejected"]);
    expect(response.body.records[1].problem.type).toBe(
      ingestionProblems.idempotencyKeyConflict.type,
    );
    expect(await system.storedCrmRecords()).toEqual(storedBefore);
  });

  it.each([
    { case: "no records list", body: {} },
    { case: "an empty records list", body: { records: [] } },
  ])(
    "Given $case, when the CRM import is sent, then it is refused as invalid and no import batch is created",
    async ({ body }) => {
      const response = await system.sendCrmImportBody(body);

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain(
        PROBLEM_JSON_MEDIA_TYPE,
      );
      expect(response.body).toMatchObject({
        type: requestProblems.invalid.type,
        errors: [expect.objectContaining({ pointer: "/records" })],
      });
      expect(await system.countImportBatches()).toBe(0);
    },
  );

  it("Given the largest import the contract accepts, when it is sent, then every record is stored", async () => {
    const records = Array.from(
      { length: maximumRecordsPerImport },
      (_, index) => largestValidRecord(index),
    );

    const response = await system.importCrm(records);

    expect(response.status).toBe(201);
    expect(response.body.importBatch).toMatchObject({
      recordCount: maximumRecordsPerImport,
      storedCount: maximumRecordsPerImport,
    });
  });

  it("Given more records than one import allows, when the CRM import is sent, then it is refused as invalid and no import batch is created", async () => {
    const records = Array.from(
      { length: maximumRecordsPerImport + 1 },
      (_, index) => signedRestaurant(`CRM-${index}`),
    );

    const response = await system.importCrm(records);

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual([
      expect.objectContaining({
        pointer: "/records",
        params: { maximum: maximumRecordsPerImport },
      }),
    ]);
    expect(await system.countImportBatches()).toBe(0);
  });

  it("Given a body larger than any valid import, when it is sent, then it is refused as too large before it is read", async () => {
    const response = await system.importCrm([
      signedRestaurant("CRM-A", {
        restaurantName: "x".repeat(maximumImportBodyBytes),
      }),
    ]);

    expect(response.status).toBe(413);
    expect(response.headers["content-type"]).toContain(PROBLEM_JSON_MEDIA_TYPE);
    expect(response.body.type).toBe(requestProblems.tooLarge.type);
    expect(await system.countImportBatches()).toBe(0);
  });
});
