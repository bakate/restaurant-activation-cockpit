import { maximumRecordsPerImport } from "@workspace/ingestion-contract/import-batch";

// Each record keeps its idempotency key, so resending every import after a failure is safe:
// what was already stored comes back as duplicates.
export const splitIntoImports = <TRecord>(
  records: ReadonlyArray<TRecord>,
): ReadonlyArray<ReadonlyArray<TRecord>> =>
  Array.from(
    { length: Math.ceil(records.length / maximumRecordsPerImport) },
    (_, importIndex) =>
      records.slice(
        importIndex * maximumRecordsPerImport,
        (importIndex + 1) * maximumRecordsPerImport,
      ),
  );
