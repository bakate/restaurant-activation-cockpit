import { describe, expect, it } from "vitest";

import { createFormat } from "../../shared/format";
import { catalogs } from "../../shared/i18n/catalogs";
import { type CallListReason, describeReason } from "./reasons";

const french = catalogs.fr(createFormat("fr"));
const english = catalogs.en(createFormat("en"));

const bookingPace: CallListReason = {
  __typename: "BookingPaceBelowTrajectoryReason",
  code: "booking_pace_below_trajectory",
  weight: 40,
  explanation:
    "1 seated bookings in 6 days, 2.0 expected on the way to 10 by day 30",
  action: "Find the seated bookings still needed",
  seatedBookingCount: 1,
  expectedSeatedBookingCount: 2,
  daysIntoWindow: 6,
  activationSeatedBookingThreshold: 10,
  activationWindowDays: 30,
};

describe("Reasons", () => {
  it("Given a booking pace below its trajectory, when described in French, then the cockpit writes it from the facts", () => {
    expect(describeReason(bookingPace, french)).toMatchObject({
      explanation:
        "1 réservation honorée en 6 jours, 2 attendues pour atteindre 10 au jour 30",
      action:
        "Trouver les réservations honorées qui manquent : ouvrir des créneaux le week-end, compléter le profil",
    });
  });

  it("Given the same reason in English, when described, then the count and its noun agree", () => {
    expect(describeReason(bookingPace, english).explanation).toBe(
      "1 seated booking in 6 days, 2 expected on the way to 10 by day 30",
    );
  });

  it("Given a reason with no figures, when described in French, then it reads in French", () => {
    expect(
      describeReason(
        {
          __typename: "NoPhotosReason",
          code: "no_photos",
          weight: 15,
          explanation: "No photos on the profile",
          action: "Ask for photos",
        },
        french,
      ),
    ).toMatchObject({
      explanation: "Aucune photo sur le profil",
    });
  });

  it("Given a reason the cockpit does not know yet, when described, then it shows dbt's text as it is", () => {
    expect(
      describeReason(
        {
          __typename: "OtherReason",
          code: "a_reason_from_a_later_mart",
          weight: 10,
          explanation: "Something dbt explains",
          action: "Ask about it",
        },
        french,
      ),
    ).toMatchObject({
      explanation: "Something dbt explains",
      action: "Ask about it",
    });
  });
});
