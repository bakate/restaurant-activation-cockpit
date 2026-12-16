import { and, eq, inArray } from "drizzle-orm";

import type {
  ActivationReadModel,
  LastSync,
} from "#src/modules/activation/application/ports/activation-read-model.port";
import type { CallListCandidate } from "#src/modules/activation/domain/call-list";
import type {
  Reason,
  ReasonCatalogEntry,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";
import {
  activationScoreReasonCatalogTable,
  activationScoreReasonsTable,
  callListCandidatesTable,
  restaurantActivationsTable,
  similarRestaurantsTable,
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

export class DrizzleActivationReadModel implements ActivationReadModel {
  constructor(private readonly database: Database) {}

  callListCandidatesOf(
    accountManagerId: string,
  ): Promise<Array<CallListCandidate>> {
    return this.database
      .select({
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
      .where(eq(callListCandidatesTable.accountManagerId, accountManagerId));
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

  lastSync(): Promise<LastSync | undefined> {
    return readLastSync(this.database);
  }
}
