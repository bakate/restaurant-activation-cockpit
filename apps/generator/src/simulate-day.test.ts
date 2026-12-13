import { crmSignatureRecordSchema } from "@workspace/ingestion-contract/crm-import";
import { describe, expect, it } from "vitest";

import { simulateDay } from "./simulate-day";

const daysOfMarch2027 = Array.from(
  { length: 31 },
  (_, index) => `2027-03-${String(index + 1).padStart(2, "0")}`,
);

const signedRestaurantsOf = ({ seed }: { readonly seed: number }) =>
  daysOfMarch2027.flatMap(
    (day) => simulateDay({ seed, day }).crmImport.records,
  );

describe("simulate-day: the signed restaurants of one day, from a seed", () => {
  it("Given the same seed and day, when the day is simulated twice, then the signed restaurants are identical", () => {
    const first = simulateDay({ seed: 42, day: "2027-03-02" });
    const second = simulateDay({ seed: 42, day: "2027-03-02" });

    expect(second).toEqual(first);
  });

  it("Given another seed, when the same day is simulated, then other restaurants are signed", () => {
    const first = simulateDay({ seed: 42, day: "2027-03-02" });
    const second = simulateDay({ seed: 43, day: "2027-03-02" });

    expect(second).not.toEqual(first);
  });

  it("Given a month of days, when each is simulated, then about 180 restaurants are signed", () => {
    expect(signedRestaurantsOf({ seed: 42 }).length).toBeGreaterThanOrEqual(
      150,
    );
    expect(signedRestaurantsOf({ seed: 42 }).length).toBeLessThanOrEqual(210);
  });

  it("Given a month of days, when each is simulated, then every record follows the CRM import contract, in France, signed on its day", () => {
    for (const day of daysOfMarch2027) {
      for (const record of simulateDay({ seed: 7, day }).crmImport.records) {
        expect(crmSignatureRecordSchema.parse(record)).toEqual(record);
        expect(record).toMatchObject({ country: "FR", signedOn: day });
      }
    }
  });

  it("Given a month of days, when each is simulated, then no idempotency key is used twice", () => {
    const keys = signedRestaurantsOf({ seed: 42 }).map(
      ({ idempotencyKey }) => idempotencyKey,
    );

    expect(new Set(keys).size).toBe(keys.length);
  });
});
