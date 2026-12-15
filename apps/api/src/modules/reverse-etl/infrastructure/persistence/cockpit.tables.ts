import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  numeric,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The application schema the API reads: copies of the marts of the analytics schema, replaced by
// each sync. Each column takes its mart column's name, so a sync copies it without a mapping; the
// constraints reject a mart that breaks them, and the sync then keeps the previous data.
export const cockpitSchema = pgSchema("cockpit");

export const activationStates = ["activated", "not_activated"] as const;

// One row per live restaurant, from the restaurant_activation mart.
export const restaurantActivationsTable = cockpitSchema.table(
  "restaurant_activations",
  {
    restaurantId: text("restaurant_id").primaryKey(),
    crmAccountId: text("crm_account_id").notNull(),
    accountManagerId: text("account_manager_id").notNull(),
    restaurantName: text("restaurant_name").notNull(),
    city: text("city").notNull(),
    postalCode: text("postal_code").notNull(),
    signedOn: date("signed_on", { mode: "string" }).notNull(),
    wentLiveOn: date("went_live_on", { mode: "string" }).notNull(),
    cohortMonth: date("cohort_month", { mode: "string" }).notNull(),
    daysSinceLive: integer("days_since_live").notNull(),
    seatedBookingCount: integer("seated_booking_count").notNull(),
    activationState: text("activation_state", {
      enum: activationStates,
    }).notNull(),
    isActivationProvisional: boolean("is_activation_provisional").notNull(),
    churnedOn: date("churned_on", { mode: "string" }),
    isChurned: boolean("is_churned").notNull(),
  },
  (table) => [
    check(
      "restaurant_activations_activation_state_check",
      sql`${table.activationState} in ('activated', 'not_activated')`,
    ),
  ],
);

// One row per monthly cohort going live, from the cohort_activation mart.
export const cohortActivationsTable = cockpitSchema.table(
  "cohort_activations",
  {
    cohortMonth: date("cohort_month", { mode: "string" }).primaryKey(),
    liveRestaurantCount: integer("live_restaurant_count").notNull(),
    activatedCount: integer("activated_count").notNull(),
    activationRate: numeric("activation_rate", {
      precision: 5,
      scale: 4,
    }).notNull(),
    churnedCount: integer("churned_count").notNull(),
    isProvisional: boolean("is_provisional").notNull(),
  },
);

// One row per monthly cohort going live, from the threshold_validation mart. A rate is missing
// when its group is empty.
export const thresholdValidationsTable = cockpitSchema.table(
  "threshold_validations",
  {
    cohortMonth: date("cohort_month", { mode: "string" }).primaryKey(),
    activatedCount: integer("activated_count").notNull(),
    activatedChurnedCount: integer("activated_churned_count").notNull(),
    activatedChurnRate: numeric("activated_churn_rate", {
      precision: 5,
      scale: 4,
    }),
    notActivatedCount: integer("not_activated_count").notNull(),
    notActivatedChurnedCount: integer("not_activated_churned_count").notNull(),
    notActivatedChurnRate: numeric("not_activated_churn_rate", {
      precision: 5,
      scale: 4,
    }),
    churnRateGap: numeric("churn_rate_gap", { precision: 5, scale: 4 }),
    isFinal: boolean("is_final").notNull(),
  },
);

// One row per quarantine reason, from the quarantine_counts mart: the records that count in no
// metric, and why (ADR 0003). Every reason is listed, even at zero.
export const quarantineCountsTable = cockpitSchema.table("quarantine_counts", {
  quarantineReason: text("quarantine_reason").primaryKey(),
  source: text("source").notNull(),
  quarantinedRecordCount: integer("quarantined_record_count").notNull(),
});

// One row per sync that changed the cockpit data, committed with that data: the last row is the
// last successful sync. A rerun that changes nothing adds no row.
export const syncsTable = cockpitSchema.table("syncs", {
  id: uuid("id").primaryKey().defaultRandom(),
  syncedAt: timestamp("synced_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  // The day the marts describe; missing when they are empty, as on an empty raw schema.
  asOfDay: date("as_of_day", { mode: "string" }),
  restaurantCount: integer("restaurant_count").notNull(),
  cohortCount: integer("cohort_count").notNull(),
  changedRowCount: integer("changed_row_count").notNull(),
});
