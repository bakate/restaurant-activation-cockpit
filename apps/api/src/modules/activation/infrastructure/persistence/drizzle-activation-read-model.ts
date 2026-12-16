import { and, eq, inArray } from "drizzle-orm";

import type {
  ActivationReadModel,
  LastSync,
} from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  type BlockedRestaurant,
  type OnboardingItem,
  onboardingItems,
} from "#src/modules/activation/domain/blocked-restaurant";
import type { CallListCandidate } from "#src/modules/activation/domain/call-list";
import type { Cohort } from "#src/modules/activation/domain/cohort";
import type { QuarantineCount } from "#src/modules/activation/domain/quarantine";
import type {
  Reason,
  ReasonCatalogEntry,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";
import {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  blockedRestaurantsTable,
  callListCandidatesTable,
  cohortActivationsTable,
  quarantineCountsTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
  thresholdValidationsTable,
} from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import { readLastSync } from "#src/modules/reverse-etl/infrastructure/persistence/sync-cockpit";
import type { Database } from "#src/shared/infrastructure/database/database.module";

import { parseReasonFacts } from "./reason-facts";

const restaurantColumns = {
  id: restaurantActivationsTable.restaurantId,
  name: restaurantActivationsTable.restaurantName,
  city: restaurantActivationsTable.city,
  wentLiveOn: restaurantActivationsTable.wentLiveOn,
  daysSinceLive: restaurantActivationsTable.daysSinceLive,
  seatedBookingCount: restaurantActivationsTable.seatedBookingCount,
  activationState: restaurantActivationsTable.activationState,
  isActivationProvisional: restaurantActivationsTable.isActivationProvisional,
  isChurned: restaurantActivationsTable.isChurned,
};

type SimilarRestaurantsRow = typeof similarRestaurantsTable.$inferSelect;

const toSimilarRestaurants = (
  row: SimilarRestaurantsRow,
): SimilarRestaurants => {
  const {
    restaurantId,
    area,
    similarRestaurantCount,
    medianPhotoCount,
    medianWeekendSlotCount,
    medianSeatedBookingCount,
  } = row;

  if (
    !row.hasEnoughSimilarRestaurants ||
    medianPhotoCount === null ||
    medianWeekendSlotCount === null ||
    medianSeatedBookingCount === null
  ) {
    return { kind: "not_enough", restaurantId, area, similarRestaurantCount };
  }

  return {
    kind: "medians",
    restaurantId,
    area,
    similarRestaurantCount,
    medianPhotoCount,
    medianWeekendSlotCount,
    medianSeatedBookingCount,
  };
};

// PostgreSQL's numeric reaches JavaScript as a string, so it keeps its 4 decimals exactly; a rate
// needs no more than a number's precision.
const rateOf = (value: string): number => Number(value);

const optionalRateOf = (value: string | null): number | null =>
  value === null ? null : rateOf(value);

const toCohort = ({
  cohort,
  thresholdValidation,
}: {
  readonly cohort: typeof cohortActivationsTable.$inferSelect;
  readonly thresholdValidation: typeof thresholdValidationsTable.$inferSelect;
}): Cohort => ({
  cohortMonth: cohort.cohortMonth,
  liveRestaurantCount: cohort.liveRestaurantCount,
  activatedCount: cohort.activatedCount,
  activationRate: rateOf(cohort.activationRate),
  churnedCount: cohort.churnedCount,
  isProvisional: cohort.isProvisional,
  thresholdValidation: {
    activatedCount: thresholdValidation.activatedCount,
    activatedChurnedCount: thresholdValidation.activatedChurnedCount,
    activatedChurnRate: optionalRateOf(thresholdValidation.activatedChurnRate),
    notActivatedCount: thresholdValidation.notActivatedCount,
    notActivatedChurnedCount: thresholdValidation.notActivatedChurnedCount,
    notActivatedChurnRate: optionalRateOf(
      thresholdValidation.notActivatedChurnRate,
    ),
    churnRateGap: optionalRateOf(thresholdValidation.churnRateGap),
    isFinal: thresholdValidation.isFinal,
  },
});

type BlockedRestaurantRow = typeof blockedRestaurantsTable.$inferSelect;

// The mart's flag that tells each item is missing.
const missingFlagByItem = {
  menu: "isMenuMissing",
  bank_details: "isBankDetailsMissing",
  photos: "isPhotosMissing",
} as const satisfies Record<OnboardingItem, keyof BlockedRestaurantRow>;

const toBlockedRestaurant = (row: BlockedRestaurantRow): BlockedRestaurant => ({
  id: row.restaurantId,
  name: row.restaurantName,
  city: row.city,
  signedOn: row.signedOn,
  daysSinceSignature: row.daysSinceSignature,
  missingItems: onboardingItems.filter((item) => row[missingFlagByItem[item]]),
});

export class DrizzleActivationReadModel implements ActivationReadModel {
  constructor(private readonly database: Database) {}

  async blockedRestaurants(): Promise<Array<BlockedRestaurant>> {
    const rows = await this.database.select().from(blockedRestaurantsTable);

    return rows.map(toBlockedRestaurant);
  }

  async callListCandidatesOf(
    accountManagerIds: ReadonlyArray<string>,
  ): Promise<Array<CallListCandidate>> {
    if (accountManagerIds.length === 0) {
      return [];
    }

    return this.database
      .select({
        accountManagerId: callListCandidatesTable.accountManagerId,
        restaurant: restaurantColumns,
        commitmentEndsOn: callListCandidatesTable.commitmentEndsOn,
        daysLeftInCommitment: callListCandidatesTable.daysLeftInCommitment,
      })
      .from(callListCandidatesTable)
      .innerJoin(
        restaurantActivationsTable,
        eq(
          callListCandidatesTable.restaurantId,
          restaurantActivationsTable.restaurantId,
        ),
      )
      .where(
        inArray(callListCandidatesTable.accountManagerId, [
          ...accountManagerIds,
        ]),
      );
  }

  async cohorts(): Promise<Array<Cohort>> {
    const rows = await this.database
      .select({
        cohort: cohortActivationsTable,
        thresholdValidation: thresholdValidationsTable,
      })
      .from(cohortActivationsTable)
      // Both marts group restaurant_activation by cohort, and one sync copies both.
      .innerJoin(
        thresholdValidationsTable,
        eq(
          cohortActivationsTable.cohortMonth,
          thresholdValidationsTable.cohortMonth,
        ),
      );

    return rows.map(toCohort);
  }

  portfolioOf(accountManagerId: string): Promise<Array<Restaurant>> {
    return this.database
      .select(restaurantColumns)
      .from(restaurantActivationsTable)
      .where(eq(restaurantActivationsTable.accountManagerId, accountManagerId));
  }

  async isInPortfolio({
    restaurantId,
    accountManagerId,
  }: {
    readonly restaurantId: string;
    readonly accountManagerId: string;
  }): Promise<boolean> {
    const rows = await this.database
      .select({ restaurantId: restaurantActivationsTable.restaurantId })
      .from(restaurantActivationsTable)
      .where(
        and(
          eq(restaurantActivationsTable.restaurantId, restaurantId),
          eq(restaurantActivationsTable.accountManagerId, accountManagerId),
        ),
      )
      .limit(1);

    return rows.length > 0;
  }

  async reasonCatalogEntry(
    code: string,
  ): Promise<ReasonCatalogEntry | undefined> {
    const [entry] = await this.database
      .select({
        code: activationScoreReasonCatalogTable.reason,
        weight: activationScoreReasonCatalogTable.weight,
        action: activationScoreReasonCatalogTable.action,
      })
      .from(activationScoreReasonCatalogTable)
      .where(eq(activationScoreReasonCatalogTable.reason, code));

    return entry;
  }

  async reasonsOf(
    restaurantIds: ReadonlyArray<string>,
  ): Promise<Array<Reason>> {
    if (restaurantIds.length === 0) {
      return [];
    }

    const rows = await this.database
      .select({
        restaurantId: activationScoreReasonsTable.restaurantId,
        code: activationScoreReasonsTable.reason,
        weight: activationScoreReasonsTable.weight,
        explanation: activationScoreReasonsTable.explanation,
        action: activationScoreReasonsTable.action,
        facts: activationScoreReasonsTable.facts,
      })
      .from(activationScoreReasonsTable)
      .where(
        inArray(activationScoreReasonsTable.restaurantId, [...restaurantIds]),
      );

    return rows.map(({ facts, ...reason }) => ({
      ...reason,
      facts: parseReasonFacts(reason.code, facts),
    }));
  }

  async similarRestaurantsOf(
    restaurantIds: ReadonlyArray<string>,
  ): Promise<Array<SimilarRestaurants>> {
    if (restaurantIds.length === 0) {
      return [];
    }

    const rows = await this.database
      .select()
      .from(similarRestaurantsTable)
      .where(inArray(similarRestaurantsTable.restaurantId, [...restaurantIds]));

    return rows.map(toSimilarRestaurants);
  }

  quarantineCounts(): Promise<Array<QuarantineCount>> {
    return this.database.select().from(quarantineCountsTable);
  }

  lastSync(): Promise<LastSync | undefined> {
    return readLastSync(this.database);
  }
}
