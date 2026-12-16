// drizzle-kit generates migrations from this file only (drizzle.config.ts): export every table here.

export { followUpsTable } from "#src/modules/activation/infrastructure/persistence/follow-ups.table";
export {
  importBatchesTable,
  importRecordsTable,
  rawSchema,
} from "#src/modules/ingestion/infrastructure/persistence/import-batch.table";
export {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  blockedRestaurantsTable,
  callListCandidatesTable,
  cockpitSchema,
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  syncsTable,
  thresholdValidationsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
