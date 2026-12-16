import { count, desc, sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";

import type { Clock } from "#src/shared/application/ports/clock";
import type { Database } from "#src/shared/infrastructure/database/database.module";
import {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  blockedRestaurantsTable,
  callListCandidatesTable,
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  syncsTable,
  thresholdValidationsTable,
} from "./cockpit.tables";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// dbt builds the marts in this schema (dbt/profiles.yml).
const martSchema = "analytics";

// Each cockpit table copies the mart of this name; its primary key, of one column or more, is the
// mart's key.
type MartCopy = {
  readonly mart: string;
  readonly table: PgTable;
};

const martCopies = [
  { mart: "restaurant_activation", table: restaurantActivationsTable },
  { mart: "call_list_candidates", table: callListCandidatesTable },
  {
    mart: "activation_score_reason_catalog",
    table: activationScoreReasonCatalogTable,
  },
  { mart: "activation_score_reasons", table: activationScoreReasonsTable },
  { mart: "similar_restaurants", table: similarRestaurantsTable },
  { mart: "blocked_restaurants", table: blockedRestaurantsTable },
  { mart: "cohort_activation", table: cohortActivationsTable },
  { mart: "threshold_validation", table: thresholdValidationsTable },
  { mart: "quarantine_counts", table: quarantineCountsTable },
] as const satisfies ReadonlyArray<MartCopy>;

export type LastSync = {
  readonly syncedAt: Temporal.Instant;
  // The day the marts describe; null when they were empty.
  readonly asOfDay: string | null;
};

// "unchanged": the marts held nothing new, so no sync was recorded and lastSync is the earlier one.
export type SyncCockpitResult = {
  readonly status: "synced" | "unchanged";
  readonly changedRowCount: number;
  readonly lastSync: LastSync;
};

const quote = (identifier: string): string => `"${identifier}"`;

const martTable = (mart: string): string =>
  `${quote(martSchema)}.${quote(mart)}`;

const keyColumnsOf = (table: PgTable): ReadonlyArray<string> => {
  const { name, columns, primaryKeys } = getTableConfig(table);
  const singleKey = columns
    .filter((column) => column.primary)
    .map((column) => column.name);
  const keyColumns =
    singleKey.length > 0
      ? singleKey
      : (primaryKeys[0]?.columns.map((column) => column.name) ?? []);
  if (keyColumns.length === 0) {
    throw new Error(`The cockpit table ${name} has no primary key to sync on.`);
  }

  return keyColumns;
};

// Upserts every mart row, rewriting only the rows that differ, then deletes the rows the mart no
// longer holds, such as a restaurant quarantined since. Returns the number of rows it changed.
const copyMart = async (
  transaction: Transaction,
  { mart, table }: MartCopy,
): Promise<number> => {
  const { schema, name, columns: tableColumns } = getTableConfig(table);
  const keys = keyColumnsOf(table).map(quote);
  const target = `${quote(schema ?? "public")}.${quote(name)}`;
  const source = martTable(mart);
  const columns = tableColumns.map((column) => quote(column.name));
  const columnList = columns.join(", ");
  const updatedColumns = columns.filter((column) => !keys.includes(column));
  const listOf = (prefix: string): string =>
    updatedColumns.map((column) => `${prefix}.${column}`).join(", ");
  const sameKey = keys
    .map((key) => `mart.${key} = synced.${key}`)
    .join(" AND ");

  const upserted = await transaction.execute(
    sql.raw(`
      INSERT INTO ${target} (${columnList})
      SELECT ${columnList} FROM ${source}
      ON CONFLICT (${keys.join(", ")}) DO UPDATE
      SET ${updatedColumns.map((column) => `${column} = excluded.${column}`).join(", ")}
      WHERE (${listOf(target)}) IS DISTINCT FROM (${listOf("excluded")})
    `),
  );
  const deleted = await transaction.execute(
    sql.raw(`
      DELETE FROM ${target} AS synced
      WHERE NOT EXISTS (SELECT 1 FROM ${source} AS mart WHERE ${sameKey})
    `),
  );

  return (upserted.rowCount ?? 0) + (deleted.rowCount ?? 0);
};

const countRows = async (
  transaction: Transaction,
  table: PgTable,
): Promise<number> => {
  const [row] = await transaction.select({ rowCount: count() }).from(table);

  return row?.rowCount ?? 0;
};

const selectLastSync = async (
  executor: Database | Transaction,
): Promise<LastSync | undefined> => {
  const [lastSync] = await executor
    .select({ syncedAt: syncsTable.syncedAt, asOfDay: syncsTable.asOfDay })
    .from(syncsTable)
    .orderBy(desc(syncsTable.syncedAt))
    .limit(1);

  return (
    lastSync && {
      syncedAt: Temporal.Instant.from(lastSync.syncedAt),
      asOfDay: lastSync.asOfDay,
    }
  );
};

// The last successful sync, whose date the cockpit shows: undefined before the first one.
export const readLastSync = (
  database: Database,
): Promise<LastSync | undefined> => selectLastSync(database);

// The in-house reverse ETL: copies the marts of the analytics schema into the cockpit schema, in
// one transaction. Readers see the previous sync until it commits, and keep seeing it if any
// statement fails. Run again on the same marts, it changes nothing and records no sync.
export const syncCockpit = ({
  database,
  clock,
}: {
  readonly database: Database;
  readonly clock: Clock;
}): Promise<SyncCockpitResult> =>
  database.transaction(async (transaction) => {
    // One sync at a time: a second one waits for this one to commit. Readers are never blocked.
    await transaction.execute(
      sql`LOCK TABLE ${syncsTable} IN SHARE ROW EXCLUSIVE MODE`,
    );

    let changedRowCount = 0;
    for (const martCopy of martCopies) {
      changedRowCount += await copyMart(transaction, martCopy);
    }

    const previousSync = await selectLastSync(transaction);
    if (changedRowCount === 0 && previousSync !== undefined) {
      return { status: "unchanged", changedRowCount, lastSync: previousSync };
    }

    const { rows } = await transaction.execute<{ as_of_day: string | null }>(
      sql.raw(
        `SELECT max(as_of_day)::text AS as_of_day FROM ${martTable("cohort_activation")}`,
      ),
    );
    const asOfDay = rows[0]?.as_of_day ?? null;
    const syncedAt = clock.now();

    await transaction.insert(syncsTable).values({
      syncedAt: syncedAt.toString(),
      asOfDay,
      restaurantCount: await countRows(transaction, restaurantActivationsTable),
      cohortCount: await countRows(transaction, cohortActivationsTable),
      changedRowCount,
    });

    return {
      status: "synced",
      changedRowCount,
      lastSync: { syncedAt, asOfDay },
    };
  });
