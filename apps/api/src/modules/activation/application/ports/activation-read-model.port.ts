import type { CallListCandidate } from "#src/modules/activation/domain/call-list";
import type {
  Reason,
  Restaurant,
  SimilarRestaurants,
} from "#src/modules/activation/domain/restaurant";

export type LastSync = {
  readonly syncedAt: Temporal.Instant;
  readonly asOfDay: string | null;
};

// The cockpit schema the reverse ETL fills each night, read only: the API never reads analytics.
export type ActivationReadModel = {
  // In no particular order: the order is the domain's.
  callListCandidatesOf(
    accountManagerId: string,
  ): Promise<Array<CallListCandidate>>;
  portfolioOf(accountManagerId: string): Promise<Array<Restaurant>>;
  // One query for many restaurants, so a list never loads them one by one. In no particular order.
  reasonsOf(restaurantIds: ReadonlyArray<string>): Promise<Array<Reason>>;
  similarRestaurantsOf(
    restaurantIds: ReadonlyArray<string>,
  ): Promise<Array<SimilarRestaurants>>;
  lastSync(): Promise<LastSync | undefined>;
};

export const ACTIVATION_READ_MODEL = Symbol("ACTIVATION_READ_MODEL");
