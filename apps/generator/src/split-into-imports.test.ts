import { maximumRecordsPerImport } from "@workspace/ingestion-contract/import-batch";
import { describe, expect, it } from "vitest";

import { splitIntoImports } from "./split-into-imports";

const recordsNumbered = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

describe("split-into-imports: no import exceeds the contract's limit", () => {
  it("Given more records than one import allows, when they are split, then every import is full but the last, and no record is lost or reordered", () => {
    const records = recordsNumbered(maximumRecordsPerImport * 2 + 1);

    const imports = splitIntoImports(records);

    expect(imports.map((records) => records.length)).toEqual([
      maximumRecordsPerImport,
      maximumRecordsPerImport,
      1,
    ]);
    expect(imports.flat()).toEqual(records);
  });

  it.each([
    { case: "a day without signature", count: 0, imports: 0 },
    { case: "a usual day", count: 8, imports: 1 },
  ])(
    "Given $case, when the records are split, then $imports import is sent",
    ({ count, imports }) => {
      expect(splitIntoImports(recordsNumbered(count))).toHaveLength(imports);
    },
  );
});
