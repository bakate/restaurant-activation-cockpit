import { describe, expect, it } from "vitest";

import {
  buildCallList,
  type CallListCandidate,
  type CallListFacts,
} from "./call-list";
import type { FollowUp } from "./follow-up";
import type {
  Reason,
  ReasonCatalogEntry,
  SimilarRestaurants,
} from "./restaurant";

const now = Temporal.Instant.from("2027-03-02T08:00:00Z");

const noFollowUpYet: ReasonCatalogEntry = {
  code: "no_follow_up_yet",
  weight: 10,
  action: "Call the restaurant: nobody has followed it up yet",
};

const candidate = ({
  id,
  daysLeftInCommitment = 30,
}: {
  readonly id: string;
  readonly daysLeftInCommitment?: number;
}): CallListCandidate => ({
  accountManagerId: "account-manager-01",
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

const reason = ({
  restaurantId,
  code,
  weight,
}: Pick<Reason, "restaurantId" | "code" | "weight">): Reason => ({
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

const followUp = ({
  id,
  restaurantId,
  daysAgo,
  accountManagerId = "account-manager-01",
}: {
  readonly id: string;
  readonly restaurantId: string;
  readonly daysAgo: number;
  readonly accountManagerId?: string;
}): FollowUp => ({
  id,
  restaurantId,
  accountManagerId,
  type: "call",
  outcome: "not_reached",
  note: "",
  followedUpAt: now.subtract({ minutes: Math.round(daysAgo * 24 * 60) }),
});

// Every candidate gets a similar restaurants row, as the mart gives it, and no follow-up unless
// a scenario records one.
const factsOf = ({
  candidates,
  reasons,
  followUps = [],
}: {
  readonly candidates: ReadonlyArray<CallListCandidate>;
  readonly reasons: ReadonlyArray<Reason>;
  readonly followUps?: ReadonlyArray<FollowUp>;
}): CallListFacts => ({
  candidates,
  reasons,
  similarRestaurants: candidates.map(({ restaurant }) =>
    notEnoughSimilar(restaurant.id),
  ),
  followUps,
  noFollowUpYet,
  now,
});

const idsOf = (facts: CallListFacts) =>
  buildCallList(facts).map(({ restaurant }) => restaurant.id);

describe("Call list", () => {
  it("Given a candidate with reasons, when the call list is built, then its score is the sum of their weights and the weightiest reason comes first", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [
          reason({ restaurantId: "BO-1", code: "no_menu", weight: 15 }),
          reason({
            restaurantId: "BO-1",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
          reason({
            restaurantId: "BO-1",
            code: "no_weekend_slots_open",
            weight: 20,
          }),
        ],
        followUps: [followUp({ id: "F-1", restaurantId: "BO-1", daysAgo: 2 })],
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
            reason({
              restaurantId: "BO-1",
              code: "booking_pace_below_trajectory",
              weight: 40,
            }),
            reason({
              restaurantId: "BO-2",
              code: "booking_pace_below_trajectory",
              weight: 40,
            }),
            reason({ restaurantId: "BO-2", code: "no_photos", weight: 15 }),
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
            reason({
              restaurantId: "BO-1",
              code: "booking_pace_below_trajectory",
              weight: 40,
            }),
            reason({
              restaurantId: "BO-2",
              code: "booking_pace_below_trajectory",
              weight: 40,
            }),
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
        ...factsOf({ candidates: [candidate({ id: "BO-1" })], reasons: [] }),
        similarRestaurants: [],
      }),
    ).toThrow("No similar restaurants for BO-1.");
  });
});

describe("Follow-ups on the call list", () => {
  it("Given a candidate nobody has followed up, when the call list is built, then it has the no follow-up yet reason, weighed by the reason catalog, and is overdue", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [
          reason({
            restaurantId: "BO-1",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
        ],
      }),
    );

    expect(entry?.activationScore).toBe(50);
    expect(entry?.reasons.at(-1)).toEqual({
      restaurantId: "BO-1",
      code: "no_follow_up_yet",
      weight: 10,
      explanation: "No follow-up recorded yet",
      action: "Call the restaurant: nobody has followed it up yet",
      facts: { kind: "no_follow_up_yet" },
    });
    expect(entry?.isFollowUpOverdue).toBe(true);
  });

  it("Given a candidate followed up by a colleague two days ago, when the call list is built, then it has no follow-up yet reason no more and is not overdue", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [
          reason({
            restaurantId: "BO-1",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
        ],
        followUps: [
          followUp({
            id: "F-1",
            restaurantId: "BO-1",
            daysAgo: 2,
            accountManagerId: "account-manager-02",
          }),
        ],
      }),
    );

    expect(entry?.activationScore).toBe(40);
    expect(entry?.reasons.map(({ code }) => code)).toEqual([
      "booking_pace_below_trajectory",
    ]);
    expect(entry?.isFollowUpOverdue).toBe(false);
  });

  it("Given a candidate last followed up more than 7 days ago, when the call list is built, then it is overdue, without the no follow-up yet reason", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [
          reason({
            restaurantId: "BO-1",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
        ],
        followUps: [
          followUp({ id: "F-1", restaurantId: "BO-1", daysAgo: 7.01 }),
        ],
      }),
    );

    expect(entry?.activationScore).toBe(40);
    expect(entry?.isFollowUpOverdue).toBe(true);
  });

  it("Given two candidates with the same reasons, when one is followed up, then the other comes first", () => {
    const facts = (followUps: ReadonlyArray<FollowUp>) =>
      factsOf({
        candidates: [
          candidate({ id: "BO-1", daysLeftInCommitment: 5 }),
          candidate({ id: "BO-2", daysLeftInCommitment: 40 }),
        ],
        reasons: [
          reason({
            restaurantId: "BO-1",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
          reason({
            restaurantId: "BO-2",
            code: "booking_pace_below_trajectory",
            weight: 40,
          }),
        ],
        followUps,
      });

    expect(idsOf(facts([]))).toEqual(["BO-1", "BO-2"]);
    expect(
      idsOf(facts([followUp({ id: "F-1", restaurantId: "BO-1", daysAgo: 0 })])),
    ).toEqual(["BO-2", "BO-1"]);
  });

  it("Given several follow-ups of a candidate, when the call list is built, then they come with it, the latest first", () => {
    const [entry] = buildCallList(
      factsOf({
        candidates: [candidate({ id: "BO-1" })],
        reasons: [],
        followUps: [
          followUp({ id: "F-old", restaurantId: "BO-1", daysAgo: 20 }),
          followUp({ id: "F-new", restaurantId: "BO-1", daysAgo: 1 }),
          followUp({ id: "F-other", restaurantId: "BO-2", daysAgo: 1 }),
        ],
      }),
    );

    expect(entry?.followUps.map(({ id }) => id)).toEqual(["F-new", "F-old"]);
  });

  it("Given a reason catalog without the no follow-up yet reason, when a candidate needs it, then building the call list fails rather than under-score it", () => {
    expect(() =>
      buildCallList({
        ...factsOf({ candidates: [candidate({ id: "BO-1" })], reasons: [] }),
        noFollowUpYet: undefined,
      }),
    ).toThrow("The reason catalog has no no_follow_up_yet reason.");
  });
});
