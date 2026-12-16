import { useQuery } from "@tanstack/react-query";
import {
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
} from "@workspace/ui/core";
import { IconSearch, IconSearchOff } from "@workspace/ui/icons";
import { useState } from "react";

import { graphql } from "../../generated/graphql";
import { EmptyMessage, LoadFailure } from "../../shared/feedback/feedback";
import { executeGraphQL } from "../../shared/graphql-client";
import { useI18n } from "../../shared/i18n/i18n";
import { ActivationStateBadge } from "../activation/activation-state-badge";
import type { Persona } from "../personas/persona";
import {
  countByGroup,
  filterPortfolio,
  type PortfolioGroupFilter,
  type PortfolioRestaurant,
  portfolioGroups,
} from "./portfolio-filter";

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
  (groupFilters as ReadonlyArray<string>).includes(value);

const PortfolioTable = ({
  restaurants,
}: {
  readonly restaurants: ReadonlyArray<PortfolioRestaurant>;
}) => {
  const { t, format } = useI18n();

  return (
    <Table.ScrollContainer minWidth={640}>
      <Table highlightOnHover verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t.portfolio.columns.restaurant}</Table.Th>
            <Table.Th>{t.portfolio.columns.city}</Table.Th>
            <Table.Th>{t.portfolio.columns.liveSince}</Table.Th>
            <Table.Th ta="right">{t.portfolio.columns.seatedBookings}</Table.Th>
            <Table.Th>{t.portfolio.columns.activation}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {restaurants.map((restaurant) => (
            <Table.Tr key={restaurant.id}>
              <Table.Td fw={500}>{restaurant.name}</Table.Td>
              <Table.Td>{restaurant.city}</Table.Td>
              <Table.Td>{format.day(restaurant.wentLiveOn)}</Table.Td>
              <Table.Td ta="right">{restaurant.seatedBookingCount}</Table.Td>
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
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<PortfolioGroupFilter>("all");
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
  const shownRestaurants = filterPortfolio(restaurants, { group, search });

  return (
    <Stack gap="md">
      <Group gap="sm" align="center">
        <TextInput
          flex={1}
          miw={220}
          aria-label={t.portfolio.searchLabel}
          placeholder={t.portfolio.searchPlaceholder}
          leftSection={<IconSearch size={16} aria-hidden />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        <SegmentedControl
          value={group}
          onChange={(value) => {
            if (isGroupFilter(value)) {
              setGroup(value);
            }
          }}
          data={groupFilters.map((filter) => ({
            value: filter,
            label: `${t.portfolio.groups[filter]} ${counts[filter]}`,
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
        <>
          <Text size="sm" c="dimmed">
            {t.portfolio.restaurantCount(shownRestaurants.length)}
          </Text>
          <PortfolioTable restaurants={shownRestaurants} />
        </>
      )}
    </Stack>
  );
};
