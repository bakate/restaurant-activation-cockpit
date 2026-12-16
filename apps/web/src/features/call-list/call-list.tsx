import {
  Alert,
  Badge,
  Card,
  Group,
  List,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import { graphql } from "../../generated/graphql";
import type { CallListQuery } from "../../generated/graphql/graphql";
import { executeGraphQL } from "../../shared/graphql-client";
import type { Persona } from "../personas/persona";
import { describeSimilarRestaurants } from "./similar-restaurants";

const callListDocument = graphql(`
  query CallList {
    callList {
      activationScore
      commitmentEndsOn
      daysLeftInCommitment
      restaurant {
        id
        name
        city
        daysSinceLive
        seatedBookingCount
        isActivationProvisional
      }
      reasons {
        code
        weight
        explanation
        action
      }
      similarRestaurants {
        __typename
        ... on SimilarRestaurantMedians {
          area
          similarRestaurantCount
          medianPhotoCount
          medianWeekendSlotCount
          medianSeatedBookingCount
        }
        ... on NotEnoughSimilarRestaurants {
          area
          similarRestaurantCount
        }
      }
    }
  }
`);

type CallListEntry = CallListQuery["callList"][number];

const CallListCard = ({ entry }: { readonly entry: CallListEntry }) => {
  const { restaurant } = entry;

  return (
    <Card withBorder>
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start">
          <Stack gap={2}>
            <Text fw={600}>{restaurant.name}</Text>
            <Text size="sm" c="dimmed">
              {restaurant.city} · live for {restaurant.daysSinceLive} days ·{" "}
              {restaurant.seatedBookingCount} seated bookings in its window
              {restaurant.isActivationProvisional ? " (provisional)" : ""}
            </Text>
          </Stack>
          <Stack gap={4} align="flex-end">
            <Badge size="lg" color="red" variant="light">
              Score {entry.activationScore}
            </Badge>
            <Text size="xs" c="dimmed">
              Commitment ends in {entry.daysLeftInCommitment} days
            </Text>
          </Stack>
        </Group>
        <List spacing="xs" size="sm">
          {entry.reasons.map((reason) => (
            <List.Item key={reason.code}>
              <Text size="sm">
                <Text span fw={600}>
                  +{reason.weight}
                </Text>{" "}
                {reason.explanation}
              </Text>
              <Text size="sm" c="dimmed">
                {reason.action}
              </Text>
            </List.Item>
          ))}
        </List>
        <Text size="sm" fs="italic">
          {describeSimilarRestaurants(entry.similarRestaurants)}
        </Text>
      </Stack>
    </Card>
  );
};

// The account manager's at-risk restaurants in call order, every one of them.
export const CallList = ({ persona }: { readonly persona: Persona }) => {
  const callList = useQuery({
    queryKey: ["call-list", persona.id],
    queryFn: () =>
      executeGraphQL({ document: callListDocument, personaId: persona.id }),
  });

  if (callList.isPending) {
    return <Loader />;
  }
  if (callList.isError) {
    return (
      <Alert color="red" title="The call list could not be loaded">
        {callList.error.message}
      </Alert>
    );
  }

  const entries = callList.data.callList;

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        {entries.length} restaurants to call
      </Title>
      {entries.length === 0 ? (
        <Text c="dimmed">No restaurant of your portfolio is at risk.</Text>
      ) : (
        entries.map((entry) => (
          <CallListCard key={entry.restaurant.id} entry={entry} />
        ))
      )}
    </Stack>
  );
};
