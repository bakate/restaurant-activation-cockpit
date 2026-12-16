import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
} from "@workspace/ui/core";
import { IconSearch } from "@workspace/ui/icons";
import { useState } from "react";

import { graphql } from "../../generated/graphql";
import { formatCount, formatDay } from "../../shared/format";
import { executeGraphQL } from "../../shared/graphql-client";
import { ActivationStateBadge } from "../activation/activation-state-badge";
import type { Persona } from "../personas/persona";
import {
  countByGroup,
  filterPortfolio,
  type PortfolioGroupFilter,
  type PortfolioRestaurant,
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

const groupLabels = {
  all: "All",
  not_activated: "Not activated",
  activated: "Activated",
  churned: "Churned",
} as const satisfies Record<PortfolioGroupFilter, string>;

const groupFilters = Object.keys(groupLabels) as Array<PortfolioGroupFilter>;

const isGroupFilter = (value: string): value is PortfolioGroupFilter =>
  Object.hasOwn(groupLabels, value);

const PortfolioTable = ({
  restaurants,
}: {
  readonly restaurants: ReadonlyArray<PortfolioRestaurant>;
}) => (
  <Table.ScrollContainer minWidth={640}>
    <Table highlightOnHover verticalSpacing="sm">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Restaurant</Table.Th>
          <Table.Th>City</Table.Th>
          <Table.Th>Live since</Table.Th>
          <Table.Th ta="right">Seated bookings</Table.Th>
          <Table.Th>Activation</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {restaurants.map((restaurant) => (
          <Table.Tr key={restaurant.id}>
            <Table.Td fw={500}>{restaurant.name}</Table.Td>
            <Table.Td>{restaurant.city}</Table.Td>
            <Table.Td>{formatDay(restaurant.wentLiveOn)}</Table.Td>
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

export const usePortfolio = (persona: Persona) =>
  useQuery({
    queryKey: ["portfolio", persona.id],
    queryFn: () =>
      executeGraphQL({ document: portfolioDocument, personaId: persona.id }),
  });

const PortfolioSkeleton = () => (
  <Stack gap="sm" aria-busy aria-label="Loading the portfolio">
    <Skeleton height={36} />
    {[1, 2, 3, 4, 5, 6].map((placeholder) => (
      <Skeleton key={placeholder} height={20} mt="xs" />
    ))}
  </Stack>
);

// Every live restaurant the account manager owns, activated or not: where they look one up
// before an inbound call, so the search comes first.
export const Portfolio = ({ persona }: { readonly persona: Persona }) => {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<PortfolioGroupFilter>("all");
  const portfolio = usePortfolio(persona);

  if (portfolio.isPending) {
    return <PortfolioSkeleton />;
  }
  if (portfolio.isError) {
    return (
      <Alert color="danger" title="The portfolio could not be loaded">
        {portfolio.error.message}
      </Alert>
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
          aria-label="Search a restaurant"
          placeholder="Search a restaurant or a city"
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
            label: `${groupLabels[filter]} ${counts[filter]}`,
          }))}
        />
      </Group>
      {shownRestaurants.length === 0 ? (
        <Text c="dimmed">No restaurant matches this search.</Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            {formatCount(shownRestaurants.length, {
              one: "restaurant",
              other: "restaurants",
            })}
          </Text>
          <PortfolioTable restaurants={shownRestaurants} />
        </>
      )}
    </Stack>
  );
};
