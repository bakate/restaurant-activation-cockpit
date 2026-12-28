import { desc } from "drizzle-orm";

import { syncsTable } from "./cockpit.tables";
import type { Database, Transaction } from "./database.module";

export type LastSync = {
  readonly syncedAt: Temporal.Instant;
  // The day the marts describe; null when they were empty.
  readonly asOfDay: string | null;
};

// The last successful sync, whose date the cockpit shows: undefined before the first one.
export const readLastSync = async (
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
