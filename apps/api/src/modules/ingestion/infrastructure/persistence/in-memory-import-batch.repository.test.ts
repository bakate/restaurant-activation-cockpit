import { describeImportBatchRepositoryContract } from "./import-batch-repository.contract";
import { InMemoryImportBatchRepository } from "./in-memory-import-batch.repository";

describeImportBatchRepositoryContract({
  adapter: "in memory",
  createRepository: async () => new InMemoryImportBatchRepository(),
});
