import type { PortfolioQuery } from "../../generated/graphql/graphql";

export type PortfolioRestaurant = PortfolioQuery["portfolio"][number];

// A partition of the portfolio, along the lifecycle: a live restaurant is activated or not, a
// churned one has left, whatever its activation state was.
export const portfolioGroups = [
  "not_activated",
  "activated",
  "churned",
] as const;

export type PortfolioGroup = (typeof portfolioGroups)[number];

export type PortfolioGroupFilter = PortfolioGroup | "all";

export const portfolioGroupOf = (
  restaurant: PortfolioRestaurant,
): PortfolioGroup => {
  if (restaurant.isChurned) {
    return "churned";
  }
  return restaurant.activationState === "ACTIVATED"
    ? "activated"
    : "not_activated";
};

export const countByGroup = (
  restaurants: ReadonlyArray<PortfolioRestaurant>,
): Record<PortfolioGroupFilter, number> => {
  const counts = {
    all: restaurants.length,
    not_activated: 0,
    activated: 0,
    churned: 0,
  };
  for (const restaurant of restaurants) {
    counts[portfolioGroupOf(restaurant)] += 1;
  }
  return counts;
};

// "Évry" matches "evry": an account manager types a name heard on the phone, without accents.
const normalize = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const matchesSearch = (
  restaurant: PortfolioRestaurant,
  search: string,
): boolean =>
  normalize(restaurant.name).includes(search) ||
  normalize(restaurant.city).includes(search);

export const filterPortfolio = (
  restaurants: ReadonlyArray<PortfolioRestaurant>,
  {
    group,
    search,
  }: { readonly group: PortfolioGroupFilter; readonly search: string },
): Array<PortfolioRestaurant> => {
  const normalizedSearch = normalize(search);

  return restaurants.filter(
    (restaurant) =>
      (group === "all" || portfolioGroupOf(restaurant) === group) &&
      matchesSearch(restaurant, normalizedSearch),
  );
};
