import { describe, expect, it } from "vitest";

import {
  countByGroup,
  filterPortfolio,
  type PortfolioRestaurant,
} from "./portfolio-filter";

const restaurant = (
  overrides: Partial<PortfolioRestaurant> & Pick<PortfolioRestaurant, "id">,
): PortfolioRestaurant => ({
  name: "Le Comptoir",
  city: "Lyon",
  wentLiveOn: "2026-10-01",
  seatedBookingCount: 4,
  activationState: "NOT_ACTIVATED",
  isActivationProvisional: false,
  isChurned: false,
  ...overrides,
});

const portfolio = [
  restaurant({ id: "r1", name: "Le Comptoir", city: "Lyon" }),
  restaurant({
    id: "r2",
    name: "La Table",
    city: "Nantes",
    activationState: "ACTIVATED",
  }),
  restaurant({
    id: "r3",
    name: "Chez Paul",
    city: "Lille",
    activationState: "ACTIVATED",
    isChurned: true,
  }),
  restaurant({ id: "r4", name: "Le Café", city: "Évry" }),
];

const idsOf = (restaurants: ReadonlyArray<PortfolioRestaurant>) =>
  restaurants.map(({ id }) => id);

describe("Portfolio filter", () => {
  it("Given a portfolio, when counted, then churned restaurants form their own group and the groups add up to the portfolio", () => {
    expect(countByGroup(portfolio)).toEqual({
      all: 4,
      not_activated: 2,
      activated: 1,
      churned: 1,
    });
  });

  it("Given a group, when the portfolio is filtered, then only its restaurants remain", () => {
    expect(
      idsOf(filterPortfolio(portfolio, { group: "activated", search: "" })),
    ).toEqual(["r2"]);
    expect(
      idsOf(filterPortfolio(portfolio, { group: "churned", search: "" })),
    ).toEqual(["r3"]);
  });

  it("Given a search, when the portfolio is filtered, then it matches the name or the city, ignoring case and accents", () => {
    expect(
      idsOf(filterPortfolio(portfolio, { group: "all", search: "  cafe " })),
    ).toEqual(["r4"]);
    expect(
      idsOf(filterPortfolio(portfolio, { group: "all", search: "evry" })),
    ).toEqual(["r4"]);
    expect(
      idsOf(filterPortfolio(portfolio, { group: "all", search: "NANTES" })),
    ).toEqual(["r2"]);
  });

  it("Given a search and a group, when the portfolio is filtered, then both apply", () => {
    expect(
      idsOf(
        filterPortfolio(portfolio, { group: "activated", search: "comptoir" }),
      ),
    ).toEqual([]);
  });
});
