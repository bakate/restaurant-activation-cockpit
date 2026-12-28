// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { Portfolio } from "./portfolio";
import type { PortfolioRestaurant } from "./portfolio-filter";
import { portfolioPageSize } from "./portfolio-order";

const camille: Persona = {
  id: "am-1",
  name: "Camille Laurent",
  role: "ACCOUNT_MANAGER",
};

// One more restaurant than a page holds, each live a day after the previous one.
const restaurants = Array.from(
  { length: portfolioPageSize + 1 },
  (_, index): PortfolioRestaurant => ({
    id: `r${index}`,
    name: `Restaurant ${String(index).padStart(2, "0")}`,
    city: "Lyon",
    wentLiveOn: `2026-10-${String(index + 1).padStart(2, "0")}`,
    seatedBookingCount: index,
    activationState: index % 2 === 0 ? "ACTIVATED" : "NOT_ACTIVATED",
    isActivationProvisional: false,
    isChurned: false,
  }),
);

const restaurantNamesShown = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

describe("Portfolio", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("Given a portfolio larger than a page, when it opens, then the most recently live restaurants come first, a page at a time", async () => {
    answerRequestsWith(graphQLAnswer({ data: { portfolio: restaurants } }));
    renderView(<Portfolio persona={camille} />);

    await screen.findByRole("table");

    expect(restaurantNamesShown()[0]).toBe("Restaurant 25");
    expect(restaurantNamesShown()).toHaveLength(portfolioPageSize);
    expect(screen.getByText("1–25 sur 26 restaurants")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));

    expect(restaurantNamesShown()).toEqual(["Restaurant 00"]);
  });

  it("Given the portfolio, when the visitor sorts by name, then the table and its header say it is sorted from A", async () => {
    answerRequestsWith(graphQLAnswer({ data: { portfolio: restaurants } }));
    renderView(<Portfolio persona={camille} />);

    fireEvent.click(await screen.findByRole("button", { name: /Restaurant/ }));

    expect(restaurantNamesShown()[0]).toBe("Restaurant 00");
    expect(
      screen
        .getByRole("columnheader", { name: /Restaurant/ })
        .getAttribute("aria-sort"),
    ).toBe("ascending");
  });

  // The locale's percent sign follows a narrow no-break space in French: \s matches it.
  it("Given the portfolio, when it opens, then the visitor reads how it splits between activated, not activated and churned", async () => {
    answerRequestsWith(graphQLAnswer({ data: { portfolio: restaurants } }));
    renderView(<Portfolio persona={camille} />);

    const breakdown = await screen.findByRole("region", {
      name: "Répartition du portefeuille",
    });

    expect(within(breakdown).getByText(/^Activés/).textContent).toMatch(
      /^Activés 13 \(50\s?%\)$/,
    );
    expect(within(breakdown).getByText(/^Non activés/).textContent).toMatch(
      /^Non activés 13 \(50\s?%\)$/,
    );
    expect(within(breakdown).getByText(/^Résiliés/).textContent).toMatch(
      /^Résiliés 0 \(0\s?%\)$/,
    );
  });
});
