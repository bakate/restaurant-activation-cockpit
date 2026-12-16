import type {
  FollowUp,
  FollowUpToRecord,
} from "#src/modules/activation/domain/follow-up";

// The follow-ups the cockpit records: the only data the API writes itself (ADR 0004).
export type FollowUpRepository = {
  record(followUp: FollowUpToRecord): Promise<FollowUp>;
  // One query for many restaurants, by any account manager. In no particular order.
  followUpsOf(restaurantIds: ReadonlyArray<string>): Promise<Array<FollowUp>>;
};

export const FOLLOW_UP_REPOSITORY = Symbol("FOLLOW_UP_REPOSITORY");
