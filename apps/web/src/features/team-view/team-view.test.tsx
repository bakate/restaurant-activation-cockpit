// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  isInaccessible,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalePicker } from "#src/shared/i18n/locale-picker.tsx";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { Cohorts } from "./cohorts";
import { TeamFollowUps } from "./team-follow-ups";

const claire: Persona = {
  id: "team-lead-01",
  name: "Claire Dubois",
  role: "TEAM_LEAD",
};

const camille = { id: "account-manager-01", name: "Camille Laurent" };
const hugo = { id: "account-manager-02", name: "Hugo Martin" };

const teamsAnswer = graphQLAnswer({
  data: {
    teams: [
      {
        teamLead: { id: claire.id, name: claire.name },
        accountManagers: [
          {
            accountManager: camille,
            atRiskRestaurantCount: 4,
            followedUpWithin7DaysCount: 3,
            overdueRestaurantCount: 1,
          },
          {
            accountManager: hugo,
            atRiskRestaurantCount: 0,
            followedUpWithin7DaysCount: 0,
            overdueRestaurantCount: 0,
          },
        ],
      },
    ],
  },
});

const overdueRestaurantsAnswer = graphQLAnswer({
  data: {
    overdueRestaurants: {
      __typename: "OverdueRestaurants",
      restaurants: [
        {
          activationScore: 65,
          daysLeftInCommitment: 10,
          restaurant: { id: "BO-C3", name: "Chez Paul", city: "Lyon" },
          followUps: [
            {
              id: "F-1",
              type: "CALL",
              outcome: "NOT_REACHED",
              followedUpAt: "2027-02-22T09:30:00Z",
              accountManagerName: "Camille Laurent",
            },
          ],
        },
      ],
    },
  },
});

// Testing Library reads a no-break space, as French puts before "%", as a plain space: the
// expectations write it so, with no invisible character in the source.

const requestBodyOf = (call: number) => {
  const init = vi.mocked(globalThis.fetch).mock.calls[call]?.[1];

  return JSON.parse(String(init?.body));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Team follow-ups", () => {
  it("Given a team lead, when the team view opens, then each account manager has a card with their at-risk restaurants, the share followed up within 7 days and the overdue ones", async () => {
    answerRequestsWith(teamsAnswer);

    renderView(<TeamFollowUps persona={claire} />);

    const camilleCard = await screen.findByRole("article", {
      name: "Camille Laurent",
    });
    // Her own team: her name is already in the cockpit's header.
    expect(screen.queryByText("Équipe de Claire Dubois")).toBeNull();
    // Each figure is a group named by its label: a screen reader announces both together.
    expect(
      within(
        within(camilleCard).getByRole("group", { name: "À risque" }),
      ).getByText("4"),
    ).toBeDefined();
    expect(
      within(
        within(camilleCard).getByRole("group", { name: "En retard" }),
      ).getByText("1"),
    ).toBeDefined();
    expect(
      within(camilleCard).getByText("75 % relancés sous 7 jours"),
    ).toBeDefined();
    expect(
      within(camilleCard).getByRole("button", {
        name: "Voir 1 restaurant en retard de Camille Laurent",
      }),
    ).toBeDefined();
  });

  it("Given the head of sales, when the team view opens, then each team is named after its team lead", async () => {
    answerRequestsWith(
      graphQLAnswer({
        data: {
          teams: [
            {
              teamLead: { id: claire.id, name: claire.name },
              accountManagers: [],
            },
            {
              teamLead: { id: "team-lead-02", name: "Mehdi Saïdi" },
              accountManagers: [],
            },
          ],
        },
      }),
    );

    renderView(
      <TeamFollowUps
        persona={{
          id: "head-of-sales",
          name: "Anne Rousseau",
          role: "HEAD_OF_SALES",
        }}
      />,
    );

    expect(await screen.findByText("Équipe de Claire Dubois")).toBeDefined();
    expect(screen.getByText("Équipe de Mehdi Saïdi")).toBeDefined();
  });

  it("Given an account manager with nothing overdue, when the team view opens, then there is nothing to open for them", async () => {
    answerRequestsWith(teamsAnswer);

    renderView(<TeamFollowUps persona={claire} />);

    await screen.findByText("Hugo Martin");
    expect(screen.queryByRole("button", { name: /Hugo Martin/ })).toBeNull();
  });

  it("Given an account manager with an overdue restaurant, when the team lead opens it, then the restaurant shows with its last follow-up", async () => {
    answerRequestsWith(teamsAnswer, overdueRestaurantsAnswer);
    renderView(<TeamFollowUps persona={claire} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Voir 1 restaurant en retard de Camille Laurent",
      }),
    );

    expect(await screen.findByText("Chez Paul")).toBeDefined();
    expect(
      screen.getByText("Relances en retard de Camille Laurent"),
    ).toBeDefined();
    expect(
      screen.getByText(
        "Appel, non joint, par Camille Laurent, le 22 févr. 2027, 10:30",
      ),
    ).toBeDefined();
    expect(requestBodyOf(1).variables).toEqual({
      accountManagerId: camille.id,
    });
  });

  it("Given an account manager the API says is not in the team, when the team lead opens them, then nothing of theirs is shown", async () => {
    answerRequestsWith(
      teamsAnswer,
      graphQLAnswer({
        data: {
          overdueRestaurants: {
            __typename: "AccountManagerNotInTeam",
          },
        },
      }),
    );
    renderView(<TeamFollowUps persona={claire} />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Camille Laurent/ }),
    );

    expect(
      await screen.findByText(
        "Cet account manager n'est pas dans une équipe que vous managez.",
      ),
    ).toBeDefined();
  });
});

const cohortsAnswer = graphQLAnswer({
  data: {
    cohorts: [
      {
        cohortMonth: "2027-02-01",
        liveRestaurantCount: 180,
        activationRate: 0.5,
        isProvisional: true,
        thresholdValidation: {
          activatedCount: 0,
          activatedChurnedCount: 0,
          activatedChurnRate: null,
          notActivatedCount: 180,
          notActivatedChurnedCount: 2,
          notActivatedChurnRate: 0.0111,
          churnRateGap: null,
          isFinal: false,
        },
      },
      {
        cohortMonth: "2026-08-01",
        liveRestaurantCount: 200,
        activationRate: 0.65,
        isProvisional: false,
        thresholdValidation: {
          activatedCount: 130,
          activatedChurnedCount: 13,
          activatedChurnRate: 0.1,
          notActivatedCount: 70,
          notActivatedChurnedCount: 25,
          notActivatedChurnRate: 0.3571,
          churnRateGap: 0.2571,
          isFinal: true,
        },
      },
      {
        cohortMonth: "2026-07-01",
        liveRestaurantCount: 190,
        activationRate: 0.6,
        isProvisional: false,
        thresholdValidation: {
          activatedCount: 114,
          activatedChurnedCount: 12,
          activatedChurnRate: 0.1053,
          notActivatedCount: 76,
          notActivatedChurnedCount: 26,
          notActivatedChurnRate: 0.3421,
          churnRateGap: 0.2368,
          isFinal: true,
        },
      },
      {
        cohortMonth: "2026-06-01",
        liveRestaurantCount: 170,
        activationRate: 0.55,
        isProvisional: false,
        thresholdValidation: {
          activatedCount: 130,
          activatedChurnedCount: 13,
          activatedChurnRate: 0.1,
          notActivatedCount: 70,
          notActivatedChurnedCount: 25,
          notActivatedChurnRate: 0.3571,
          churnRateGap: 0.2571,
          isFinal: true,
        },
      },
    ],
  },
});

const rowOf = async (month: string): Promise<HTMLElement> => {
  const table = await screen.findByRole("table");
  const row = (await within(table).findByText(month)).closest("tr");
  if (row === null) {
    throw new Error(`No row for ${month}.`);
  }

  return row;
};

// A visitor's pointer over the chart, from its left edge: Recharts shows the nearest cohort.
const pointAt = (chart: HTMLElement, fromLeft: number): void => {
  const plot = chart.querySelector(".recharts-wrapper");
  if (plot === null) {
    throw new Error("The chart is not drawn.");
  }
  fireEvent.mouseMove(plot, { clientX: fromLeft, clientY: 100 });
};

// The months the chart's axis reads, left to right.
const chartMonthsOf = (chart: HTMLElement): Array<string> =>
  within(chart)
    .getAllByText(/ 20\d\d$/)
    .map((tick) => tick.textContent ?? "");

describe("Cohorts", () => {
  // jsdom lays nothing out: the chart gets the size a browser would give it, or draws nothing.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(220);
  });

  it("Given a finished cohort, when the cohorts open, then it shows its activation rate at day 37 and its final threshold validation", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const august = await rowOf("août 2026");
    expect(within(august).getByText("65 %")).toBeDefined();
    expect(within(august).queryByText("Provisoire")).toBeNull();
    expect(within(august).getByText("10 % (13/130)")).toBeDefined();
    expect(within(august).getByText("35,7 % (25/70)")).toBeDefined();
    expect(within(august).getByText("+25,7 pts")).toBeDefined();
    expect(within(august).getByText("Définitive")).toBeDefined();
  });

  it("Given the current cohort, when the cohorts open, then its rate is marked provisional and its validation is in progress", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const february = await rowOf("février 2027");
    expect(within(february).getByText("Provisoire")).toBeDefined();
    expect(within(february).getByText("En cours")).toBeDefined();
    // No activated restaurant yet: no churn rate to compare.
    expect(within(february).getAllByText("–")).toHaveLength(2);
  });

  it("Given a finished cohort after another, when the cohorts open, then its activation rate shows its change from the previous cohort", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const august = await rowOf("août 2026");
    const rate = within(august).getByRole("group", {
      name: "Taux d'activation à J37",
    });
    expect(within(rate).getByText("65 %")).toBeDefined();
    expect(within(rate).getByText("+5 pts")).toBeDefined();
    expect(within(rate).getByText("en hausse")).toBeDefined();
  });

  it("Given the current cohort, when the cohorts open, then its provisional rate shows no change from the previous cohort yet", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const february = await rowOf("février 2027");
    const rate = within(february).getByRole("group", {
      name: "Taux d'activation à J37",
    });
    expect(within(rate).getByText("50 %")).toBeDefined();
    expect(within(rate).queryByText(/pts$/)).toBeNull();
  });

  it("Given the first cohort, when the cohorts open, then its activation rate has no change to show", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const june = await rowOf("juin 2026");
    const rate = within(june).getByRole("group", {
      name: "Taux d'activation à J37",
    });
    expect(within(rate).getByText("55 %")).toBeDefined();
    expect(within(rate).queryByText(/pts$/)).toBeNull();
  });

  it("Given the cohorts, when they open, then a chart of their activation rates, captioned for a screen reader, comes before the table", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const chart = await screen.findByRole("figure", {
      name: /^Taux d'activation à J37 de chaque cohorte, mois après mois/,
    });
    expect(within(chart).getByText("Taux définitif")).toBeDefined();
    expect(within(chart).getByText("Taux provisoire")).toBeDefined();
    expect(chart.compareDocumentPosition(screen.getByRole("table"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("Given the cohorts, when a screen reader reads them, then it skips the chart and reads every figure in the table", async () => {
    answerRequestsWith(cohortsAnswer);

    renderView(<Cohorts persona={claire} />);

    const chart = await screen.findByRole("figure", {
      name: /^Taux d'activation à J37/,
    });
    expect(isInaccessible(within(chart).getByText("Taux définitif"))).toBe(
      true,
    );
    expect(within(await rowOf("août 2026")).getByText("65 %")).toBeDefined();
  });

  it("Given the last final cohort before a provisional one, when a visitor points at it on the chart, then the chart names its rate once, as final", async () => {
    answerRequestsWith(cohortsAnswer);
    renderView(<Cohorts persona={claire} />);
    const chart = await screen.findByRole("figure", {
      name: /^Taux d'activation à J37/,
    });

    // From the left, past June and July: August, where the dashed segment starts.
    pointAt(chart, 560);

    expect(await within(chart).findByText("65 %")).toBeDefined();
    expect(within(chart).getAllByText("65 %")).toHaveLength(1);
    // The legend names the provisional series; the tooltip does not.
    expect(within(chart).getAllByText("Taux provisoire")).toHaveLength(1);
  });

  it("Given cohorts listed oldest first, when the chart draws them, then it still reads from the oldest month to the latest", async () => {
    const { cohorts } = (await cohortsAnswer().json()).data;
    answerRequestsWith(
      graphQLAnswer({ data: { cohorts: cohorts.toReversed() } }),
    );
    renderView(<Cohorts persona={claire} />);

    const chart = await screen.findByRole("figure", {
      name: /^Taux d'activation à J37/,
    });

    expect(chartMonthsOf(chart)).toEqual([
      "juin 2026",
      "juil. 2026",
      "août 2026",
      "févr. 2027",
    ]);
  });

  it("Given a visitor reading English, when the cohorts open, then the chart's caption and series are in English", async () => {
    answerRequestsWith(cohortsAnswer);
    renderView(
      <>
        <LocalePicker />
        <Cohorts persona={claire} />
      </>,
    );
    await rowOf("août 2026");

    fireEvent.click(screen.getByRole("radio", { name: "EN" }));

    const chart = await screen.findByRole("figure", {
      name: /^Activation rate at day 37 of each cohort, month over month/,
    });
    expect(within(chart).getByText("Final rate")).toBeDefined();
    expect(within(chart).getByText("Provisional rate")).toBeDefined();
  });

  it("Given a visitor reading English, when the cohorts open, then a change and its screen-reader words are in English", async () => {
    answerRequestsWith(cohortsAnswer);
    renderView(
      <>
        <LocalePicker />
        <Cohorts persona={claire} />
      </>,
    );
    await rowOf("août 2026");

    fireEvent.click(screen.getByRole("radio", { name: "EN" }));

    const august = await rowOf("August 2026");
    const rate = within(august).getByRole("group", {
      name: "Activation rate at day 37",
    });
    expect(within(rate).getByText("65%")).toBeDefined();
    expect(within(rate).getByText("up")).toBeDefined();
  });
});
