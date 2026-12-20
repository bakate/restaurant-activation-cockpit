import { describe, expect, it } from "vitest";

import type { PortfolioRestaurant } from "./portfolio-filter";
import {
  defaultPortfolioSort,
  nextPortfolioSort,
  pageOfPortfolio,
  portfolioPageSize,
  sortPortfolio,
} from "./portfolio-order";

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
  restaurant({
    id: "r1",
    name: "Le Zinc",
    wentLiveOn: "2026-09-01",
    seatedBookingCount: 12,
  }),
  restaurant({
    id: "r2",
    name: "L'Atelier",
    wentLiveOn: "2026-11-15",
    seatedBookingCount: 3,
  }),
  restaurant({
    id: "r3",
    name: "Écume",
    wentLiveOn: "2026-10-20",
    seatedBookingCount: 12,
  }),
];

const namesOf = (restaurants: ReadonlyArray<PortfolioRestaurant>) =>
  restaurants.map(({ name }) => name);

describe("Portfolio order", () => {
  it("Given a portfolio, when it opens, then the most recently live restaurants come first", () => {
    expect(namesOf(sortPortfolio(portfolio, defaultPortfolioSort))).toEqual([
      "L'Atelier",
      "Écume",
      "Le Zinc",
    ]);
  });

  it("Given a sort by name, when sorted, then accents do not push a restaurant to the end", () => {
    expect(
      namesOf(
        sortPortfolio(portfolio, { column: "name", direction: "ascending" }),
      ),
    ).toEqual(["Écume", "L'Atelier", "Le Zinc"]);
  });

  it("Given two restaurants with as many seated bookings, when sorted by seated bookings, then they keep the order of their names", () => {
    expect(
      namesOf(
        sortPortfolio(portfolio, {
          column: "seatedBookingCount",
          direction: "descending",
        }),
      ),
    ).toEqual(["Écume", "Le Zinc", "L'Atelier"]);
  });

  it("Given a sorted column, when it is clicked again, then the order reverses; when another is clicked, then counts start from the most", () => {
    const byName = { column: "name", direction: "ascending" } as const;

    expect(nextPortfolioSort(byName, "name")).toEqual({
      column: "name",
      direction: "descending",
    });
    expect(nextPortfolioSort(byName, "seatedBookingCount")).toEqual({
      column: "seatedBookingCount",
      direction: "descending",
    });
  });

  it("Given more restaurants than a page holds, when the second page shows, then it says which restaurants it shows", () => {
    const many = Array.from({ length: portfolioPageSize + 5 }, (_, index) =>
      restaurant({ id: `r${index}` }),
    );

    expect(pageOfPortfolio(many, 2)).toMatchObject({
      page: 2,
      pageCount: 2,
      first: portfolioPageSize + 1,
      last: portfolioPageSize + 5,
    });
  });

  it("Given a search that narrows the portfolio, when the page shown is past the end, then the last page shows", () => {
    expect(pageOfPortfolio(portfolio, 4)).toMatchObject({
      page: 1,
      pageCount: 1,
      first: 1,
      last: 3,
    });
  });
});
