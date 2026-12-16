// drizzle-kit generates migrations from this file only (drizzle.config.ts): export every table here.

export {
  importBatchesTable,
  importRecordsTable,
  rawSchema,
} from "#src/modules/ingestion/infrastructure/persistence/import-batch.table";
export {
  activationScoreReasonsTable,
  callListCandidatesTable,
  cockpitSchema,
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  syncsTable,
  thresholdValidationsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
