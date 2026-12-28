import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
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
    // An account manager reads their own portfolio.
    index("restaurant_activations_account_manager_id_index").on(
      table.accountManagerId,
    ),
  ],
);

// One row per call list candidate, from the call_list_candidates mart: the live restaurants at
// risk, not churned and still in their commitment (ADR 0004). The API orders them.
export const callListCandidatesTable = cockpitSchema.table(
  "call_list_candidates",
  {
    restaurantId: text("restaurant_id").primaryKey(),
    accountManagerId: text("account_manager_id").notNull(),
    restaurantName: text("restaurant_name").notNull(),
    area: text("area").notNull(),
    wentLiveOn: date("went_live_on", { mode: "string" }).notNull(),
    daysSinceLive: integer("days_since_live").notNull(),
    activationState: text("activation_state", {
      enum: activationStates,
    }).notNull(),
    isActivationProvisional: boolean("is_activation_provisional").notNull(),
    activationScore: integer("activation_score").notNull(),
    reasonCount: integer("reason_count").notNull(),
    commitmentEndsOn: date("commitment_ends_on", { mode: "string" }).notNull(),
    daysLeftInCommitment: integer("days_left_in_commitment").notNull(),
  },
  (table) => [
    check(
      "call_list_candidates_activation_state_check",
      sql`${table.activationState} in ('activated', 'not_activated')`,
    ),
    // An account manager reads their own call list.
    index("call_list_candidates_account_manager_id_index").on(
      table.accountManagerId,
    ),
  ],
);

// One row per reason that applies to a live restaurant, from the activation_score_reasons mart:
// its weight, its readable explanation, the action that fixes it and the numbers behind it.
export const activationScoreReasonsTable = cockpitSchema.table(
  "activation_score_reasons",
  {
    restaurantId: text("restaurant_id").notNull(),
    reason: text("reason").notNull(),
    weight: integer("weight").notNull(),
    explanation: text("explanation").notNull(),
    action: text("action").notNull(),
    facts: jsonb("facts").$type<Record<string, unknown>>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.restaurantId, table.reason] })],
);

// One row per reason of the activation score, from the activation_score_reason_catalog mart: its
// weight from the settings file, its action, and who computes it (ADR 0004). The API reads the
// reasons it computes itself here, such as "no follow-up yet", and never the settings file.
export const reasonComputers = ["dbt", "api"] as const;

export const activationScoreReasonCatalogTable = cockpitSchema.table(
  "activation_score_reason_catalog",
  {
    reason: text("reason").primaryKey(),
    weight: integer("weight").notNull(),
    action: text("action").notNull(),
    computedBy: text("computed_by", { enum: reasonComputers }).notNull(),
  },
  (table) => [
    check(
      "activation_score_reason_catalog_computed_by_check",
      sql`${table.computedBy} in ('dbt', 'api')`,
    ),
  ],
);

// One row per live restaurant, from the similar_restaurants mart: the medians of the activated
// restaurants of its area, missing under the minimum count. No restaurant is ever named.
export const similarRestaurantsTable = cockpitSchema.table(
  "similar_restaurants",
  {
    restaurantId: text("restaurant_id").primaryKey(),
    area: text("area").notNull(),
    similarRestaurantCount: integer("similar_restaurant_count").notNull(),
    hasEnoughSimilarRestaurants: boolean(
      "has_enough_similar_restaurants",
    ).notNull(),
    medianPhotoCount: doublePrecision("median_photo_count"),
    medianWeekendSlotCount: doublePrecision("median_weekend_slot_count"),
    medianSeatedBookingCount: doublePrecision("median_seated_booking_count"),
  },
);

// One row per blocked restaurant, from the blocked_restaurants mart: signed, not live 14 days
// after its signature, not churned, with what its profile still misses. The API orders them.
export const blockedRestaurantsTable = cockpitSchema.table(
  "blocked_restaurants",
  {
    restaurantId: text("restaurant_id").primaryKey(),
    restaurantName: text("restaurant_name").notNull(),
    city: text("city").notNull(),
    signedOn: date("signed_on", { mode: "string" }).notNull(),
    daysSinceSignature: integer("days_since_signature").notNull(),
    isMenuMissing: boolean("is_menu_missing").notNull(),
    isBankDetailsMissing: boolean("is_bank_details_missing").notNull(),
    isPhotosMissing: boolean("is_photos_missing").notNull(),
  },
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
