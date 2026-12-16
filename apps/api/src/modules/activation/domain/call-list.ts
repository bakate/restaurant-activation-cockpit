import {
  byWeightDescending,
  type Reason,
  type Restaurant,
  type SimilarRestaurants,
} from "./restaurant";

// A call list candidate of the last sync: at risk, not churned, still in its commitment.
export type CallListCandidate = {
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
};

// The facts of the last sync about the candidates, each read once for all of them.
export type CallListFacts = {
  readonly candidates: ReadonlyArray<CallListCandidate>;
  readonly reasons: ReadonlyArray<Reason>;
  readonly similarRestaurants: ReadonlyArray<SimilarRestaurants>;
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

// The call list: every candidate, never capped, with its reasons, its score and what works
// nearby, in call order. The mart has a similar restaurants row for every live restaurant, synced
// with the candidates in one transaction: a missing one is a bug, not a restaurant to skip.
export const buildCallList = ({
  candidates,
  reasons,
  similarRestaurants,
}: CallListFacts): Array<CallListEntry> => {
  const reasonsById = groupBy(reasons, (reason) => reason.restaurantId);
  const similarById = new Map(
    similarRestaurants.map((similar) => [similar.restaurantId, similar]),
  );

  return candidates
    .map((candidate): CallListEntry => {
      const { id } = candidate.restaurant;
      const similar = similarById.get(id);
      if (similar === undefined) {
        throw new Error(`No similar restaurants for ${id}.`);
      }
      const candidateReasons = (reasonsById.get(id) ?? []).toSorted(
        byWeightDescending,
      );

      return {
        ...candidate,
        reasons: candidateReasons,
        activationScore: sumOfWeights(candidateReasons),
        similarRestaurants: similar,
      };
    })
    .toSorted(callOrder);
};
