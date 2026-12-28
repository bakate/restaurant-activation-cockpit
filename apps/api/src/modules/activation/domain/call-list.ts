import { byLatestFirst, type FollowUp, isFollowUpOverdue } from "./follow-up";
import {
  byWeightDescending,
  type Reason,
  type ReasonCatalogEntry,
  type Restaurant,
  type SimilarRestaurants,
} from "./restaurant";

// A call list candidate of the last sync: at risk, not churned, still in its commitment.
export type CallListCandidate = {
  // Whose call list it is in: one read serves several call lists, as the team view needs.
  readonly accountManagerId: string;
  readonly restaurant: Restaurant;
  readonly commitmentEndsOn: string;
  readonly daysLeftInCommitment: number;
};

// A restaurant to call, with everything said about it on the call.
export type CallListEntry = CallListCandidate & {
  // The weightiest first: the one to raise first on the call.
  readonly reasons: ReadonlyArray<Reason>;
  // The sum of the weights of its reasons (ADR 0004): no point without a reason shown.
  readonly activationScore: number;
  readonly similarRestaurants: SimilarRestaurants;
  // Every follow-up of the restaurant, by any account manager, the latest first.
  readonly followUps: ReadonlyArray<FollowUp>;
  // No follow-up, reached or not, in the last 7 days.
  readonly isFollowUpOverdue: boolean;
};

export const noFollowUpYetCode = "no_follow_up_yet";

// The facts of the last sync about the candidates, each read once for all of them, and the
// follow-ups recorded since, up to now: dbt holds yesterday's facts, the API today's.
export type CallListFacts = {
  readonly candidates: ReadonlyArray<CallListCandidate>;
  readonly reasons: ReadonlyArray<Reason>;
  readonly similarRestaurants: ReadonlyArray<SimilarRestaurants>;
  readonly followUps: ReadonlyArray<FollowUp>;
  // Missing only before the first sync, when there is no candidate either.
  readonly noFollowUpYet: ReasonCatalogEntry | undefined;
  readonly now: Temporal.Instant;
};

const groupBy = <TItem>(
  items: ReadonlyArray<TItem>,
  keyOf: (item: TItem) => string,
): Map<string, Array<TItem>> => {
  const groups = new Map<string, Array<TItem>>();

  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [item]);
    } else {
      group.push(item);
    }
  }

  return groups;
};

const sumOfWeights = (reasons: ReadonlyArray<Reason>): number =>
  reasons.reduce((sum, reason) => sum + reason.weight, 0);

// The highest activation score first, then the commitment that ends soonest (ADR 0004); the
// restaurant id breaks a tie, so the same data always gives the same list.
const callOrder = (left: CallListEntry, right: CallListEntry): number =>
  right.activationScore - left.activationScore ||
  left.daysLeftInCommitment - right.daysLeftInCommitment ||
  left.restaurant.id.localeCompare(right.restaurant.id);

// The API's reason (ADR 0004): a restaurant nobody has followed up yet rises in the list. Its
// weight and action are the reason catalog's, so the settings file still weighs it.
const noFollowUpYetReason = (
  restaurantId: string,
  catalogEntry: ReasonCatalogEntry | undefined,
): Reason => {
  if (catalogEntry === undefined) {
    // biome-ignore lint/plugin/no-throw: a bug, not an expected failure: every sync copies the whole catalog.
    throw new Error(`The reason catalog has no ${noFollowUpYetCode} reason.`);
  }

  return {
    restaurantId,
    code: catalogEntry.code,
    weight: catalogEntry.weight,
    explanation: "No follow-up recorded yet",
    action: catalogEntry.action,
    facts: { kind: noFollowUpYetCode },
  };
};

// The call list: every candidate, never capped, with its reasons, its score and what works
// nearby, in call order. Follow-ups join the facts of the last sync when the list is read, so one
// recorded a minute ago already clears its reason and reorders the list; they never take a
// restaurant off it. The mart has a similar restaurants row for every live restaurant, synced
// with the candidates in one transaction: a missing one is a bug, not a restaurant to skip.
export const buildCallList = ({
  candidates,
  reasons,
  similarRestaurants,
  followUps,
  noFollowUpYet,
  now,
}: CallListFacts): Array<CallListEntry> => {
  const reasonsById = groupBy(reasons, (reason) => reason.restaurantId);
  const followUpsById = groupBy(followUps, (followUp) => followUp.restaurantId);
  const similarById = new Map(
    similarRestaurants.map((similar) => [similar.restaurantId, similar]),
  );

  return candidates
    .map((candidate): CallListEntry => {
      const { id } = candidate.restaurant;
      const similar = similarById.get(id);
      if (similar === undefined) {
        // biome-ignore lint/plugin/no-throw: a bug, not an expected failure: one sync copies both rows.
        throw new Error(`No similar restaurants for ${id}.`);
      }
      const candidateFollowUps = (followUpsById.get(id) ?? []).toSorted(
        byLatestFirst,
      );
      const candidateReasons = [
        ...(reasonsById.get(id) ?? []),
        ...(candidateFollowUps.length === 0
          ? [noFollowUpYetReason(id, noFollowUpYet)]
          : []),
      ].toSorted(byWeightDescending);

      return {
        ...candidate,
        reasons: candidateReasons,
        activationScore: sumOfWeights(candidateReasons),
        similarRestaurants: similar,
        followUps: candidateFollowUps,
        isFollowUpOverdue: isFollowUpOverdue({
          followUps: candidateFollowUps,
          now,
        }),
      };
    })
    .toSorted(callOrder);
};
