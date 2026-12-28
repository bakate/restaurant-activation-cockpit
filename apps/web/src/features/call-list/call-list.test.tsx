// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  networkDown,
  renderView,
} from "#src/test/render-view.tsx";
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
  isFollowUpOverdue: true,
  followUps: [],
};

// Followed up by a colleague two days ago: no longer overdue.
const laTable = {
  ...leComptoir,
  activationScore: 40,
  restaurant: { ...leComptoir.restaurant, id: "BO-2", name: "La Table" },
  reasons: [leComptoir.reasons[0]],
  isFollowUpOverdue: false,
  followUps: [
    {
      id: "F-1",
      type: "CALL",
      outcome: "REACHED",
      note: "Menu promis pour vendredi",
      followedUpAt: "2027-02-28T09:30:00Z",
      accountManagerName: "Hugo Martin",
    },
  ],
};

const callListAnswer = graphQLAnswer({ data: { callList: [leComptoir] } });

const twoRestaurantsAnswer = graphQLAnswer({
  data: { callList: [leComptoir, laTable] },
});

const recordedAnswer = (typename: string) =>
  graphQLAnswer({ data: { recordFollowUp: { __typename: typename } } });

const requestBodyOf = (call: number) => {
  const fetch = vi.mocked(globalThis.fetch);
  const init = fetch.mock.calls[call]?.[1];

  return JSON.parse(String(init?.body));
};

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

describe("Follow-ups on the call list", () => {
  it("Given restaurants overdue and followed up this week, when the call list opens, then it shows the overdue ones with their badge, and the others one click away", async () => {
    answerRequestsWith(twoRestaurantsAnswer);

    renderView(<CallList persona={yanis} />);

    expect(await screen.findByText("Le Comptoir")).toBeDefined();
    expect(screen.getByText("Relance en retard")).toBeDefined();
    expect(screen.queryByText("La Table")).toBeNull();

    fireEvent.click(screen.getByText("Tous 2"));

    expect(await screen.findByText("La Table")).toBeDefined();
  });

  it("Given a restaurant a colleague followed up, when the visitor shows it, then its past follow-up names the colleague and keeps the note", async () => {
    answerRequestsWith(twoRestaurantsAnswer);
    renderView(<CallList persona={yanis} />);

    fireEvent.click(await screen.findByText("Tous 2"));

    expect(
      await screen.findByText("Appel, joint, par Hugo Martin", {
        exact: false,
      }),
    ).toBeDefined();
    expect(screen.getByText("Menu promis pour vendredi")).toBeDefined();
  });

  it("Given a restaurant nobody followed up, when the call list opens, then its reason says to call it", async () => {
    answerRequestsWith(
      graphQLAnswer({
        data: {
          callList: [
            {
              ...leComptoir,
              reasons: [
                {
                  __typename: "NoFollowUpYetReason",
                  code: "no_follow_up_yet",
                  weight: 10,
                  explanation: "dbt's English",
                  action: "dbt's English",
                },
              ],
            },
          ],
        },
      }),
    );

    renderView(<CallList persona={yanis} />);

    expect(
      await screen.findByText(
        "Appeler le restaurant : personne ne l'a encore relancé",
        { exact: false },
      ),
    ).toBeDefined();
  });

  it("Given the follow-up form, when it opens, then the note warns not to enter names or personal data", async () => {
    answerRequestsWith(callListAnswer);
    renderView(<CallList persona={yanis} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Enregistrer une relance" }),
    );

    expect(
      await screen.findByText(
        "Ni nom ni donnée personnelle : seulement ce qui a été convenu.",
      ),
    ).toBeDefined();
  });

  it("Given the follow-up form, when the account manager writes a note, then the form counts its characters against the limit", async () => {
    answerRequestsWith(callListAnswer);
    renderView(<CallList persona={yanis} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Enregistrer une relance" }),
    );
    const form = within(await screen.findByRole("dialog"));
    expect(form.getByText("0 / 500 caractères")).toBeDefined();

    fireEvent.change(form.getByLabelText("Note", { exact: false }), {
      target: { value: "Menu promis pour vendredi" },
    });

    expect(form.getByText("25 / 500 caractères")).toBeDefined();
  });

  it("Given a restaurant to call, when the account manager records an email not answered, then the follow-up is sent and the call list is read again", async () => {
    answerRequestsWith(
      callListAnswer,
      recordedAnswer("FollowUp"),
      graphQLAnswer({
        data: { callList: [{ ...leComptoir, isFollowUpOverdue: false }] },
      }),
    );
    renderView(<CallList persona={yanis} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Enregistrer une relance" }),
    );
    const form = within(await screen.findByRole("dialog"));
    fireEvent.click(form.getByText("E-mail"));
    fireEvent.click(form.getByText("Non joint"));
    fireEvent.change(form.getByLabelText("Note", { exact: false }), {
      target: { value: "Guide des créneaux envoyé" },
    });
    fireEvent.click(form.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Aucune relance en retard")).toBeDefined();
    expect(requestBodyOf(1).variables).toEqual({
      input: {
        restaurantId: "BO-1",
        type: "EMAIL",
        outcome: "NOT_REACHED",
        note: "Guide des créneaux envoyé",
      },
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Given an overdue restaurant, when the account manager records a follow-up, then the cockpit confirms it and says where the restaurant went", async () => {
    answerRequestsWith(
      callListAnswer,
      recordedAnswer("FollowUp"),
      graphQLAnswer({
        data: { callList: [{ ...leComptoir, isFollowUpOverdue: false }] },
      }),
    );
    renderView(<CallList persona={yanis} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Enregistrer une relance" }),
    );
    const form = within(await screen.findByRole("dialog"));
    fireEvent.click(form.getByRole("button", { name: "Enregistrer" }));

    expect(
      await screen.findByText("Relance de Le Comptoir enregistrée"),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Le restaurant n'est plus à relancer : il reste dans « Tous ».",
      ),
    ).toBeDefined();
  });

  it("Given a restaurant no longer in the portfolio, when a follow-up is recorded, then the form says so and stays open", async () => {
    answerRequestsWith(
      callListAnswer,
      recordedAnswer("RestaurantNotInPortfolio"),
    );
    renderView(<CallList persona={yanis} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Enregistrer une relance" }),
    );
    const form = within(await screen.findByRole("dialog"));
    fireEvent.click(form.getByRole("button", { name: "Enregistrer" }));

    expect(
      await form.findByText("Ce restaurant n'est pas dans votre portefeuille."),
    ).toBeDefined();
    expect(screen.getByRole("dialog")).toBeDefined();
  });
});
