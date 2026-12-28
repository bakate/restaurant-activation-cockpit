import type { PortfolioRestaurant } from "./portfolio-filter";

export const portfolioSortColumns = [
  "name",
  "city",
  "wentLiveOn",
  "seatedBookingCount",
] as const;

export type PortfolioSortColumn = (typeof portfolioSortColumns)[number];

export type SortDirection = "ascending" | "descending";

export type PortfolioSort = {
  readonly column: PortfolioSortColumn;
  readonly direction: SortDirection;
};

// The most recently live first: the cockpit is about the restaurants that just went live.
export const defaultPortfolioSort: PortfolioSort = {
  column: "wentLiveOn",
  direction: "descending",
};

// A text column starts from A, a date or a count from the most recent or the most.
const firstDirectionOf = {
  name: "ascending",
  city: "ascending",
  wentLiveOn: "descending",
  seatedBookingCount: "descending",
} as const satisfies Record<PortfolioSortColumn, SortDirection>;

// A click on the sorted column reverses it; a click on another one sorts by it.
export const nextPortfolioSort = (
  current: PortfolioSort,
  column: PortfolioSortColumn,
): PortfolioSort =>
  current.column === column
    ? {
        column,
        direction:
          current.direction === "ascending" ? "descending" : "ascending",
      }
    : { column, direction: firstDirectionOf[column] };

type CompareRestaurants = (
  left: PortfolioRestaurant,
  right: PortfolioRestaurant,
) => number;

// Names and cities follow the visitor's locale, which the cockpit's format knows.
const comparisonsBy = (compareText: (left: string, right: string) => number) =>
  ({
    name: (left, right) => compareText(left.name, right.name),
    city: (left, right) => compareText(left.city, right.city),
    // ISO days ("2026-10-01") sort as text.
    wentLiveOn: (left, right) =>
      left.wentLiveOn.localeCompare(right.wentLiveOn),
    seatedBookingCount: (left, right) =>
      left.seatedBookingCount - right.seatedBookingCount,
  }) as const satisfies Record<PortfolioSortColumn, CompareRestaurants>;

// Equal values keep a stable order: by name, then by id.
export const sortPortfolio = ({
  restaurants,
  sort: { column, direction },
  compareText,
}: {
  readonly restaurants: ReadonlyArray<PortfolioRestaurant>;
  readonly sort: PortfolioSort;
  readonly compareText: (left: string, right: string) => number;
}): Array<PortfolioRestaurant> => {
  const sign = direction === "ascending" ? 1 : -1;
  const compareBy = comparisonsBy(compareText);

  return restaurants.toSorted(
    (left, right) =>
      sign * compareBy[column](left, right) ||
      compareBy.name(left, right) ||
      left.id.localeCompare(right.id),
  );
};

export const portfolioPageSize = 25;

export type PortfolioPage = {
  readonly restaurants: Array<PortfolioRestaurant>;
  readonly page: number;
  readonly pageCount: number;
  // 1-based positions of the first and last restaurant shown, for "26–50 of 156".
  readonly first: number;
  readonly last: number;
};

// A page past the end shows the last one: a narrower search never leaves an empty page.
export const pageOfPortfolio = (
  restaurants: ReadonlyArray<PortfolioRestaurant>,
  page: number,
): PortfolioPage => {
  const pageCount = Math.max(
    1,
    Math.ceil(restaurants.length / portfolioPageSize),
  );
  const shownPage = Math.min(Math.max(page, 1), pageCount);
  const start = (shownPage - 1) * portfolioPageSize;
  const shown = restaurants.slice(start, start + portfolioPageSize);

  return {
    restaurants: shown,
    page: shownPage,
    pageCount,
    first: shown.length === 0 ? 0 : start + 1,
    last: start + shown.length,
  };
};
