import { describe, expect, it } from "vitest";

import {
  buildCallList,
  type CallListCandidate,
  type CallListFacts,
} from "./call-list";
import type { Reason, SimilarRestaurants } from "./restaurant";

const candidate = ({
  id,
  daysLeftInCommitment = 30,
}: {
  readonly id: string;
  readonly daysLeftInCommitment?: number;
}): CallListCandidate => ({
  restaurant: {
    id,
    name: `Chez ${id}`,
    city: "Lyon",
    wentLiveOn: "2026-11-01",
    daysSinceLive: 20,
    seatedBookingCount: 2,
    activationState: "not_activated",
    isActivationProvisional: true,
    isChurned: false,
  },
  commitmentEndsOn: "2027-01-01",
  daysLeftInCommitment,
});

const reason = (
  restaurantId: string,
  code: string,
  weight: number,
): Reason => ({
  restaurantId,
  code,
  weight,
  explanation: `${code} explained`,
  action: `Fix ${code}`,
  facts: { kind: "other" },
});

const notEnoughSimilar = (restaurantId: string): SimilarRestaurants => ({
  kind: "not_enough",
  restaurantId,
  area: "Lyon 1er",
  similarRestaurantCount: 2,
});

// Every candidate gets a similar restaurants row, as the mart gives it.
const factsOf = ({
  candidates,
  reasons,
}: {
  readonly candidates: ReadonlyArray<CallListCandidate>;
  readonly reasons: ReadonlyArray<Reason>;
}): CallListFacts => ({
  candidates,
  reasons,
  similarRestaurants: candidates.map(({ restaurant }) =>
    notEnoughSimilar(restaurant.id),
  ),
});

const idsOf = (facts: CallListFacts) =>
  buildCallList(facts).map(({ restaurant }) => restaurant.id);

describe("Call list", () => {
  it("Given a candidate with reasons, when the call list is built, then its score is the sum of their weights and the weightiest reason comes first", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [
          reason("BO-1", "no_menu", 15),
          reason("BO-1", "booking_pace_below_trajectory", 40),
          reason("BO-1", "no_weekend_slots_open", 20),
        ],
      }),
    );

    expect(entry?.activationScore).toBe(75);
    expect(entry?.reasons.map(({ code }) => code)).toEqual([
      "booking_pace_below_trajectory",
      "no_weekend_slots_open",
      "no_menu",
    ]);
  });

  it("Given candidates with different activation scores, when the call list is built, then the highest score comes first", () => {
    expect(
      idsOf(
        factsOf({
          candidates: [
            candidate({ id: "BO-1", daysLeftInCommitment: 10 }),
            candidate({ id: "BO-2", daysLeftInCommitment: 60 }),
          ],
          reasons: [
            reason("BO-1", "booking_pace_below_trajectory", 40),
            reason("BO-2", "booking_pace_below_trajectory", 40),
            reason("BO-2", "no_photos", 15),
          ],
        }),
      ),
    ).toEqual(["BO-2", "BO-1"]);
  });

  it("Given candidates with the same activation score, when the call list is built, then the commitment that ends soonest comes first", () => {
    expect(
      idsOf(
        factsOf({
          candidates: [
            candidate({ id: "BO-1", daysLeftInCommitment: 40 }),
            candidate({ id: "BO-2", daysLeftInCommitment: 5 }),
          ],
          reasons: [
            reason("BO-1", "booking_pace_below_trajectory", 40),
            reason("BO-2", "booking_pace_below_trajectory", 40),
          ],
        }),
      ),
    ).toEqual(["BO-2", "BO-1"]);
  });

  it("Given candidates with the same score and days left, when the call list is built, then the order is the same every time", () => {
    const tied = [
      candidate({ id: "BO-2", daysLeftInCommitment: 5 }),
      candidate({ id: "BO-1", daysLeftInCommitment: 5 }),
    ];

    expect(idsOf(factsOf({ candidates: tied, reasons: [] }))).toEqual([
      "BO-1",
      "BO-2",
    ]);
    expect(
      idsOf(factsOf({ candidates: tied.toReversed(), reasons: [] })),
    ).toEqual(["BO-1", "BO-2"]);
  });

  it("Given a candidate whose similar restaurants are missing, when the call list is built, then it fails instead of leaving the restaurant out", () => {
    expect(() =>
      buildCallList({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [],
        similarRestaurants: [],
      }),
    ).toThrow("No similar restaurants for BO-1.");
  });
});
