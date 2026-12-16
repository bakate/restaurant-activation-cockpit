// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  answerRequestsWith,
  graphQLAnswer,
  networkDown,
  renderView,
} from "../../test/render-view";
import type { Persona } from "../personas/persona";
import { CallList } from "./call-list";

const yanis: Persona = {
  id: "account-manager-12",
  name: "Yanis Benali",
  role: "ACCOUNT_MANAGER",
};

const leComptoir = {
  activationScore: 55,
  commitmentEndsOn: "2027-01-20",
  daysLeftInCommitment: 5,
  restaurant: {
    id: "BO-1",
    name: "Le Comptoir",
    city: "Lyon",
    daysSinceLive: 40,
    seatedBookingCount: 5,
    isActivationProvisional: false,
  },
  reasons: [
    {
      __typename: "BookingPaceBelowTrajectoryReason",
      code: "booking_pace_below_trajectory",
      weight: 40,
      explanation: "dbt's English",
      action: "dbt's English",
      seatedBookingCount: 5,
      expectedSeatedBookingCount: 10,
      daysIntoWindow: 30,
      activationSeatedBookingThreshold: 10,
      activationWindowDays: 30,
    },
    {
      __typename: "NoPhotosReason",
      code: "no_photos",
      weight: 15,
      explanation: "dbt's English",
      action: "dbt's English",
    },
  ],
  similarRestaurants: {
    __typename: "NotEnoughSimilarRestaurants",
    area: "Lyon 1er",
    similarRestaurantCount: 3,
  },
};

const callListAnswer = graphQLAnswer({ data: { callList: [leComptoir] } });

const emptyAnswer = (status: number) => () => new Response("", { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Call list", () => {
  it("Given a restaurant to call, when the call list opens, then its actions show in French, with the figures of the booking pace", async () => {
    answerRequestsWith(callListAnswer);

    renderView(<CallList persona={yanis} />);

    expect(await screen.findByText("Le Comptoir")).toBeDefined();
    expect(
      screen.getByText(
        "Trouver les réservations honorées qui manquent : ouvrir des créneaux le week-end, compléter le profil",
        { exact: false },
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        "5 réservations honorées en 30 jours, 10 attendues pour atteindre 10 au jour 30",
      ),
    ).toBeDefined();
    expect(screen.getByText("5 jours restants")).toBeDefined();
  });

  it("Given a reason whose explanation repeats its action, when the call list opens, then the explanation is left to screen readers", async () => {
    answerRequestsWith(callListAnswer);

    renderView(<CallList persona={yanis} />);

    await screen.findByText("Le Comptoir");
    expect(screen.queryByText("Aucune photo sur le profil")).toBeNull();
    expect(
      screen.getByText("Pourquoi : Aucune photo sur le profil", {
        exact: false,
      }),
    ).toBeDefined();
  });

  it.each([
    ["the proxy finds no API", emptyAnswer(502)],
    ["the API is waking up", emptyAnswer(503)],
    ["the network is down", networkDown],
  ])(
    "Given %s, when the call list opens, then it says the API does not answer, and offers to try again",
    async (_, answer) => {
      answerRequestsWith(answer);

      renderView(<CallList persona={yanis} />);

      expect(
        await screen.findByText("L'API ne répond pas", { exact: false }),
      ).toBeDefined();
      expect(screen.getByRole("button", { name: "Réessayer" })).toBeDefined();
    },
  );

  it("Given an API that answers at the second try, when the visitor tries again, then the restaurants to call show", async () => {
    answerRequestsWith(emptyAnswer(502), callListAnswer);
    renderView(<CallList persona={yanis} />);

    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));

    expect(await screen.findByText("Le Comptoir")).toBeDefined();
  });

  it("Given a persona whose role is refused, when the call list opens, then it says so, without the API's message", async () => {
    answerRequestsWith(
      graphQLAnswer({
        errors: [
          {
            message: "Persona team-lead-01 may not call callList.",
            extensions: { code: "FORBIDDEN" },
          },
        ],
      }),
    );

    renderView(<CallList persona={yanis} />);

    expect(
      await screen.findByText(
        "Le rôle de cette persona ne donne pas accès à cette vue.",
      ),
    ).toBeDefined();
    expect(screen.queryByText(/may not call/)).toBeNull();
  });

  it("Given an answer the API was not meant to give, when the call list opens, then it reports an unexpected error", async () => {
    answerRequestsWith(
      () => new Response("<html>Oops</html>", { status: 500 }),
    );

    renderView(<CallList persona={yanis} />);

    expect(
      await screen.findByText("Une erreur inattendue s'est produite", {
        exact: false,
      }),
    ).toBeDefined();
  });
});
