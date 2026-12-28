// @vitest-environment jsdom
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { BlockedRestaurants } from "./blocked-restaurants";

const lucas: Persona = {
  id: "onboarding-team-01",
  name: "Lucas Petit",
  role: "ONBOARDING_TEAM",
};

// As the API sends them: the longest wait first.
const blockedRestaurantsAnswer = graphQLAnswer({
  data: {
    blockedRestaurants: [
      {
        id: "BO-40",
        name: "La Table",
        city: "Nantes",
        signedOn: "2027-01-20",
        daysSinceSignature: 40,
        missingItems: ["MENU", "BANK_DETAILS"],
      },
      {
        id: "BO-14",
        name: "Le Comptoir",
        city: "Lyon",
        signedOn: "2027-02-15",
        daysSinceSignature: 14,
        missingItems: [],
      },
    ],
  },
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Blocked restaurants", () => {
  it("Given blocked restaurants, when the onboarding team opens its view, then each shows its days since signature and what it misses, the oldest first", async () => {
    answerRequestsWith(blockedRestaurantsAnswer);

    renderView(<BlockedRestaurants persona={lucas} />);

    expect(
      await screen.findByRole("heading", { name: "2 restaurants bloqués" }),
    ).toBeDefined();
    const [, oldest, newest] = screen.getAllByRole("row");
    if (oldest === undefined || newest === undefined) {
      throw new Error("Two blocked restaurants expected.");
    }
    expect(within(oldest).getByText("La Table")).toBeDefined();
    expect(within(oldest).getByText("40 jours")).toBeDefined();
    expect(within(oldest).getByText("Menu")).toBeDefined();
    expect(within(oldest).getByText("Coordonnées bancaires")).toBeDefined();
    expect(within(oldest).queryByText("Photos")).toBeNull();
    expect(within(newest).getByText("Le Comptoir")).toBeDefined();
    expect(within(newest).getByText("14 jours")).toBeDefined();
    expect(within(newest).getByText("Rien ne manque")).toBeDefined();
  });

  it("Given blocked restaurants, when the onboarding team opens its view, then it offers no action", async () => {
    answerRequestsWith(blockedRestaurantsAnswer);

    renderView(<BlockedRestaurants persona={lucas} />);

    await screen.findByText("La Table");
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryAllByRole("link")).toEqual([]);
  });

  it("Given no blocked restaurant, when the onboarding team opens its view, then it says every restaurant signed 14 days ago or more is live", async () => {
    answerRequestsWith(graphQLAnswer({ data: { blockedRestaurants: [] } }));

    renderView(<BlockedRestaurants persona={lucas} />);

    expect(await screen.findByText("Aucun restaurant bloqué")).toBeDefined();
    expect(
      screen.getByText(
        "Chaque restaurant signé depuis 14 jours ou plus est en ligne.",
      ),
    ).toBeDefined();
  });
});
