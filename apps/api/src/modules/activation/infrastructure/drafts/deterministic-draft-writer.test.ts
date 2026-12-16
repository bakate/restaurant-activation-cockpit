import { describe, expect, it } from "vitest";

import type { DraftFacts } from "#src/modules/activation/domain/email-draft";
import { deterministicDraftWriter } from "./deterministic-draft-writer";

// La Cantine du Port, as production drafted it: live for 37 days, past its 30-day window, behind
// its booking pace and with no weekend slot open.
const laCantineDuPort: DraftFacts = {
  language: "fr",
  accountManagerName: "Camille Laurent",
  restaurant: {
    name: "La Cantine du Port",
    city: "Lyon",
    daysSinceLive: 37,
    seatedBookingCount: 8,
  },
  reasons: [
    {
      code: "booking_pace_below_trajectory",
      explanation: "8 seated bookings in 30 days",
      action: "Find the seated bookings still needed",
      facts: {
        kind: "booking_pace_below_trajectory",
        seatedBookingCount: 8,
        expectedSeatedBookingCount: 10,
        daysIntoWindow: 30,
        daysLeftInWindow: 0,
        seatedBookingsNeeded: 2,
        activationSeatedBookingThreshold: 10,
        activationWindowDays: 30,
      },
    },
    {
      code: "no_weekend_slots_open",
      explanation: "No weekend slots open",
      action: "Ask to open Friday evening and weekend slots",
      facts: { kind: "no_weekend_slots_open", weekendSlotCount: 0 },
    },
  ],
  similarRestaurants: {
    kind: "medians",
    area: "Lyon 69002",
    similarRestaurantCount: 9,
    medianPhotoCount: 15,
    medianWeekendSlotCount: 20,
    medianSeatedBookingCount: 14,
  },
  missingInformation: [],
};

const proposalsOf = (body: string): ReadonlyArray<string> =>
  body.split("\n").filter((line) => line.startsWith("- "));

describe("Deterministic draft writer", () => {
  it("Given a restaurant live for 37 days, when its draft is written, then it counts the seated bookings of its first 30 days, never as 30 days live", async () => {
    const { body } = await deterministicDraftWriter.write(laCantineDuPort);

    expect(body).toContain("en ligne depuis 37 jours");
    expect(body).toContain(
      "Votre restaurant compte 8 réservations honorées sur ses 30 premiers jours en ligne.",
    );
    expect(body).not.toContain("après 30 jours en ligne");
  });

  it("Given a booking pace behind and no weekend slot open, when the draft is written, then each reason proposes its own action, none twice", async () => {
    const { body } = await deterministicDraftWriter.write(laCantineDuPort);

    const proposals = proposalsOf(body);
    expect(proposals).toEqual([
      "- faire le point ensemble sur ce qui freine les réservations",
      "- ouvrir des créneaux le vendredi soir et le week-end",
    ]);
    expect(
      proposals.filter((proposal) => proposal.includes("week-end")),
    ).toHaveLength(1);
  });
});
