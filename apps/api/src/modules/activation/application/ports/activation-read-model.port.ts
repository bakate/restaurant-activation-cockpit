import type { BlockedRestaurant } from "#src/modules/activation/domain/blocked-restaurant";
import type { CallListCandidate } from "#src/modules/activation/domain/call-list";
import type { Cohort } from "#src/modules/activation/domain/cohort";
import type { QuarantineCount } from "#src/modules/activation/domain/quarantine";
import type {
  Reason,
  ReasonCatalogEntry,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";

export type LastSync = {
  readonly syncedAt: Temporal.Instant;
  readonly asOfDay: string | null;
};

// The cockpit schema the reverse ETL fills each night, read only: the API never reads analytics.
export type ActivationReadModel = {
  // Every blocked restaurant, with what its profile misses. In no particular order.
  blockedRestaurants(): Promise<Array<BlockedRestaurant>>;
  // The candidates of one or many account managers in one query, so a team reads as fast as one.
  // In no particular order: the order is the domain's.
  callListCandidatesOf(
    accountManagerIds: ReadonlyArray<string>,
  ): Promise<Array<CallListCandidate>>;
  portfolioOf(accountManagerId: string): Promise<Array<Restaurant>>;
  // Every monthly cohort, with its threshold validation. In no particular order.
  cohorts(): Promise<Array<Cohort>>;
  // Whether the account manager owns this live restaurant: false for one that does not exist.
  isInPortfolio(query: {
    readonly restaurantId: string;
    readonly accountManagerId: string;
  }): Promise<boolean>;
  // A reason of the reason catalog: undefined before the first sync.
  reasonCatalogEntry(code: string): Promise<ReasonCatalogEntry | undefined>;
  // One query for many restaurants, so a list never loads them one by one. In no particular order.
  reasonsOf(restaurantIds: ReadonlyArray<string>): Promise<Array<Reason>>;
  similarRestaurantsOf(
    restaurantIds: ReadonlyArray<string>,
  ): Promise<Array<SimilarRestaurants>>;
  // Every quarantine reason of every source, even at zero. In no particular order.
  quarantineCounts(): Promise<Array<QuarantineCount>>;
  lastSync(): Promise<LastSync | undefined>;
};

export const ACTIVATION_READ_MODEL = Symbol("ACTIVATION_READ_MODEL");
