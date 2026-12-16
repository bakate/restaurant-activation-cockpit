import { sql } from "drizzle-orm";
import { check, index, text, timestamp, uuid } from "drizzle-orm/pg-core";

import {
  followUpOutcomes,
  followUpTypes,
} from "#src/modules/activation/domain/follow-up";
import { cockpitSchema } from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";

// The follow-ups account managers record in the cockpit: the one table of the cockpit schema the
// API writes, and no sync copies or deletes. No foreign key to restaurant_activations: a sync may
// drop a restaurant, quarantined since, and its follow-ups must outlive that night.
export const followUpsTable = cockpitSchema.table(
  "follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    restaurantId: text("restaurant_id").notNull(),
    accountManagerId: text("account_manager_id").notNull(),
    type: text("type", { enum: followUpTypes }).notNull(),
    outcome: text("outcome", { enum: followUpOutcomes }).notNull(),
    note: text("note").notNull(),
    followedUpAt: timestamp("followed_up_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
  },
  (table) => [
    check("follow_ups_type_check", sql`${table.type} in ('call', 'email')`),
    check(
      "follow_ups_outcome_check",
      sql`${table.outcome} in ('reached', 'not_reached')`,
    ),
    // A call list reads the follow-ups of all its restaurants at once.
    index("follow_ups_restaurant_id_index").on(table.restaurantId),
  ],
);
