import { Alert, Badge, Loader, Table } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import { graphql } from "../../generated/graphql";
import type { ActivationState } from "../../generated/graphql/graphql";
import { executeGraphQL } from "../../shared/graphql-client";
import type { Persona } from "../personas/persona";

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

const activationStateLabels = {
  ACTIVATED: { label: "Activated", color: "green" },
  NOT_ACTIVATED: { label: "Not activated", color: "gray" },
} as const satisfies Record<
  ActivationState,
  { readonly label: string; readonly color: string }
>;

// Every live restaurant the account manager owns, activated or not: where they look one up
// before an inbound call.
export const Portfolio = ({ persona }: { readonly persona: Persona }) => {
  const portfolio = useQuery({
    queryKey: ["portfolio", persona.id],
    queryFn: () =>
      executeGraphQL({ document: portfolioDocument, personaId: persona.id }),
  });

  if (portfolio.isPending) {
    return <Loader />;
  }
  if (portfolio.isError) {
    return (
      <Alert color="red" title="The portfolio could not be loaded">
        {portfolio.error.message}
      </Alert>
    );
  }

  return (
    <Table.ScrollContainer minWidth={560}>
      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Restaurant</Table.Th>
            <Table.Th>City</Table.Th>
            <Table.Th>Live since</Table.Th>
            <Table.Th>Seated bookings</Table.Th>
            <Table.Th>Activation</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {portfolio.data.portfolio.map((restaurant) => {
            const state = activationStateLabels[restaurant.activationState];

            return (
              <Table.Tr key={restaurant.id}>
                <Table.Td>{restaurant.name}</Table.Td>
                <Table.Td>{restaurant.city}</Table.Td>
                <Table.Td>{restaurant.wentLiveOn}</Table.Td>
                <Table.Td>{restaurant.seatedBookingCount}</Table.Td>
                <Table.Td>
                  <Badge
                    color={restaurant.isChurned ? "red" : state.color}
                    variant="light"
                  >
                    {restaurant.isChurned ? "Churned" : state.label}
                    {restaurant.isActivationProvisional ? " (provisional)" : ""}
                  </Badge>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
};
