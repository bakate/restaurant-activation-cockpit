import { useQuery } from "@tanstack/react-query";
import {
  Box,
  Card,
  Group,
  Pagination,
  Progress,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@workspace/ui/core";
import {
  IconArrowsSort,
  IconSearch,
  IconSearchOff,
  IconSortAscending,
  IconSortDescending,
} from "@workspace/ui/icons";
import type { Intent } from "@workspace/ui/theme";
import { useState } from "react";
import { graphql } from "#src/generated/graphql/index";
import { ActivationStateBadge } from "#src/shared/activation/activation-state-badge.tsx";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";
import {
  countByGroup,
  filterPortfolio,
  type PortfolioGroup,
  type PortfolioGroupFilter,
  type PortfolioRestaurant,
  portfolioGroups,
} from "./portfolio-filter";
import {
  defaultPortfolioSort,
  nextPortfolioSort,
  type PortfolioSort,
  type PortfolioSortColumn,
  pageOfPortfolio,
  type SortDirection,
  sortPortfolio,
} from "./portfolio-order";

const portfolioDocument = graphql(`
  query Portfolio {
    portfolio {
      id
      name
      city
      wentLiveOn
      seatedBookingCount
      activationState
      isActivationProvisional
      isChurned
    }
  }
`);

const groupFilters = [
  "all",
  ...portfolioGroups,
] as const satisfies ReadonlyArray<PortfolioGroupFilter>;

const isGroupFilter = (value: string): value is PortfolioGroupFilter =>
  groupFilters.some((filter) => filter === value);

// The same intents as the activation badges, so the bar and the table read alike.
const groupIntents = {
  not_activated: "muted",
  activated: "success",
  churned: "danger",
} as const satisfies Record<PortfolioGroup, Intent>;

// How the portfolio splits along the lifecycle, at a glance, before reading a row.
const PortfolioBreakdown = ({
  counts,
}: {
  readonly counts: Record<PortfolioGroupFilter, number>;
}) => {
  const { t, format } = useI18n();
  const shareOf = (group: PortfolioGroup) =>
    counts.all === 0 ? 0 : counts[group] / counts.all;

  return (
    <Card
      component="section"
      aria-label={t.portfolio.breakdownLabel}
      withBorder
      padding="md"
    >
      <Stack gap="sm">
        <Progress.Root size="lg" aria-hidden>
          {portfolioGroups.map((group) => (
            <Tooltip
              key={group}
              label={`${t.portfolio.groups[group]} : ${counts[group]}`}
              withArrow
            >
              <Progress.Section
                value={shareOf(group) * 100}
                color={groupIntents[group]}
              />
            </Tooltip>
          ))}
        </Progress.Root>
        <Group gap="lg">
          {portfolioGroups.map((group) => (
            <Group key={group} gap={6} wrap="nowrap">
              <Box
                w={10}
                h={10}
                bg={`var(--mantine-color-${groupIntents[group]}-filled)`}
                style={{ borderRadius: "50%" }}
                aria-hidden
              />
              <Text size="sm">
                {t.portfolio.groups[group]}{" "}
                <Text span fw={600}>
                  {counts[group]}
                </Text>{" "}
                <Text span c="dimmed">
                  ({format.percent(shareOf(group))})
                </Text>
              </Text>
            </Group>
          ))}
        </Group>
      </Stack>
    </Card>
  );
};

// The catalog's name for each sortable column's header.
const headerOf = {
  name: "restaurant",
  city: "city",
  wentLiveOn: "liveSince",
  seatedBookingCount: "seatedBookings",
} as const satisfies Record<PortfolioSortColumn, string>;

const sortIcons = {
  ascending: IconSortAscending,
  descending: IconSortDescending,
} as const satisfies Record<SortDirection, typeof IconSortAscending>;

// A column header that sorts the portfolio; the screen reader hears the order through aria-sort.
const SortableHeader = ({
  column,
  sort,
  onSort,
  alignRight = false,
}: {
  readonly column: PortfolioSortColumn;
  readonly sort: PortfolioSort;
  readonly onSort: (column: PortfolioSortColumn) => void;
  readonly alignRight?: boolean;
}) => {
  const { t } = useI18n();
  const isSorted = sort.column === column;
  const SortIcon = isSorted ? sortIcons[sort.direction] : IconArrowsSort;

  return (
    <Table.Th aria-sort={isSorted ? sort.direction : "none"}>
      <UnstyledButton onClick={() => onSort(column)} fw={600} fz="sm" w="100%">
        <Group
          gap={4}
          wrap="nowrap"
          justify={alignRight ? "flex-end" : "flex-start"}
        >
          <Text span inherit style={{ whiteSpace: "nowrap" }}>
            {t.portfolio.columns[headerOf[column]]}
          </Text>
          <SortIcon
            size={14}
            aria-hidden
            color={isSorted ? undefined : "var(--mantine-color-dimmed)"}
          />
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
};

const PortfolioTable = ({
  restaurants,
  sort,
  onSort,
}: {
  readonly restaurants: ReadonlyArray<PortfolioRestaurant>;
  readonly sort: PortfolioSort;
  readonly onSort: (column: PortfolioSortColumn) => void;
}) => {
  const { t, format } = useI18n();

  return (
    <Table.ScrollContainer minWidth={640}>
      <Table highlightOnHover verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <SortableHeader column="name" sort={sort} onSort={onSort} />
            <SortableHeader column="city" sort={sort} onSort={onSort} />
            <SortableHeader column="wentLiveOn" sort={sort} onSort={onSort} />
            <SortableHeader
              column="seatedBookingCount"
              sort={sort}
              onSort={onSort}
              alignRight
            />
            <Table.Th>{t.portfolio.columns.activation}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {restaurants.map((restaurant) => (
            <Table.Tr key={restaurant.id}>
              <Table.Td fw={500}>{restaurant.name}</Table.Td>
              <Table.Td>{restaurant.city}</Table.Td>
              <Table.Td>{format.day(restaurant.wentLiveOn)}</Table.Td>
              <Table.Td
                ta="right"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {restaurant.seatedBookingCount}
              </Table.Td>
              <Table.Td>
                <ActivationStateBadge
                  activationState={restaurant.activationState}
                  isActivationProvisional={restaurant.isActivationProvisional}
                  isChurned={restaurant.isChurned}
                />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
};

export const usePortfolio = (persona: Persona) =>
  useQuery({
    queryKey: ["portfolio", persona.id],
    queryFn: () =>
      executeGraphQL({ document: portfolioDocument, personaId: persona.id }),
  });

const PortfolioSkeleton = ({ label }: { readonly label: string }) => (
  <Stack gap="sm" aria-busy aria-label={label}>
    <Skeleton height={36} />
    {[1, 2, 3, 4, 5, 6].map((placeholder) => (
      <Skeleton key={placeholder} height={20} mt="xs" />
    ))}
  </Stack>
);

// Every live restaurant the account manager owns, activated or not: where they look one up
// before an inbound call, so the search comes first.
export const Portfolio = ({ persona }: { readonly persona: Persona }) => {
  const { t, format } = useI18n();
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<PortfolioGroupFilter>("all");
  const [sort, setSort] = useState(defaultPortfolioSort);
  const [page, setPage] = useState(1);
  const portfolio = usePortfolio(persona);

  if (portfolio.isPending) {
    return <PortfolioSkeleton label={t.portfolio.loading} />;
  }
  if (portfolio.isError) {
    return (
      <LoadFailure
        title={t.portfolio.loadError}
        error={portfolio.error}
        onRetry={() => void portfolio.refetch()}
      />
    );
  }

  const restaurants = portfolio.data.portfolio;
  const counts = countByGroup(restaurants);
  const shownRestaurants = sortPortfolio({
    restaurants: filterPortfolio(restaurants, { group, search }),
    sort,
    compareText: format.compareText,
  });
  const shownPage = pageOfPortfolio(shownRestaurants, page);

  return (
    <Stack gap="md">
      <PortfolioBreakdown counts={counts} />
      <Group gap="sm" align="center">
        <TextInput
          flex={1}
          miw={220}
          aria-label={t.portfolio.searchLabel}
          placeholder={t.portfolio.searchPlaceholder}
          leftSection={<IconSearch size={16} aria-hidden />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setPage(1);
          }}
        />
        <SegmentedControl
          value={group}
          onChange={(value) => {
            if (isGroupFilter(value)) {
              setGroup(value);
              setPage(1);
            }
          }}
          data={groupFilters.map((filter) => ({
            value: filter,
            label: t.portfolio.groups[filter],
          }))}
        />
      </Group>
      {shownRestaurants.length === 0 ? (
        <EmptyMessage
          icon={IconSearchOff}
          title={t.portfolio.noMatchTitle}
          description={t.portfolio.noMatchBody}
        />
      ) : (
        <Stack gap="sm">
          <PortfolioTable
            restaurants={shownPage.restaurants}
            sort={sort}
            onSort={(column) => {
              setSort(nextPortfolioSort(sort, column));
              setPage(1);
            }}
          />
          <Group justify="space-between" gap="sm">
            <Text size="sm" c="dimmed">
              {t.portfolio.range({
                first: shownPage.first,
                last: shownPage.last,
                total: shownRestaurants.length,
              })}
            </Text>
            {shownPage.pageCount > 1 ? (
              <Pagination
                total={shownPage.pageCount}
                value={shownPage.page}
                onChange={setPage}
                size="sm"
                aria-label={t.portfolio.pagination.label}
                getItemProps={(itemPage) => ({
                  "aria-label": t.portfolio.pagination.page(itemPage),
                })}
                getControlProps={(control) =>
                  control === "previous"
                    ? { "aria-label": t.portfolio.pagination.previous }
                    : control === "next"
                      ? { "aria-label": t.portfolio.pagination.next }
                      : {}
                }
              />
            ) : null}
          </Group>
        </Stack>
      )}
    </Stack>
  );
};
