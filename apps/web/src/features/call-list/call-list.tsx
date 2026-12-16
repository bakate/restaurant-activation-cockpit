import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Card,
  Grid,
  Group,
  Skeleton,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
  VisuallyHidden,
} from "@workspace/ui/core";
import {
  type Icon,
  IconCalendarEvent,
  IconCalendarWeek,
  IconClock,
  IconMapPin,
  IconPhoto,
  IconUsers,
} from "@workspace/ui/icons";
import type { ReactNode } from "react";

import { graphql } from "../../generated/graphql";
import type { CallListQuery } from "../../generated/graphql/graphql";
import { formatCount } from "../../shared/format";
import { executeGraphQL } from "../../shared/graphql-client";
import { ProvisionalBadge } from "../activation/activation-state-badge";
import type { Persona } from "../personas/persona";
import { isCommitmentEndingSoon } from "./commitment";
import { isExplanationShown, reasonIconOf } from "./reasons";
import {
  describeSimilarRestaurants,
  type MedianKey,
} from "./similar-restaurants";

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

const iconSize = 16;

const medianIcons = {
  photos: IconPhoto,
  weekendSlots: IconCalendarWeek,
  seatedBookings: IconUsers,
} as const satisfies Record<MedianKey, Icon>;

const IconText = ({
  icon: IconComponent,
  children,
}: {
  readonly icon: Icon;
  readonly children: ReactNode;
}) => (
  <Group gap={6} wrap="nowrap">
    <IconComponent size={iconSize} aria-hidden />
    <Text size="sm">{children}</Text>
  </Group>
);

// Every entry is at risk, so the score stays neutral: the order already says who comes first.
// The colour goes to what differs between entries and asks for action: the commitment deadline.
const CallListCardHeader = ({ entry }: { readonly entry: CallListEntry }) => {
  const { restaurant } = entry;

  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap">
      <Stack gap={4}>
        <Title order={3} size="h4">
          {restaurant.name}
        </Title>
        <Group gap="md" c="dimmed">
          <IconText icon={IconMapPin}>{restaurant.city}</IconText>
          <IconText icon={IconCalendarEvent}>
            Live{" "}
            {formatCount(restaurant.daysSinceLive, {
              one: "day",
              other: "days",
            })}
          </IconText>
          <IconText icon={IconUsers}>
            {formatCount(restaurant.seatedBookingCount, {
              one: "seated booking",
              other: "seated bookings",
            })}
          </IconText>
          {restaurant.isActivationProvisional ? <ProvisionalBadge /> : null}
        </Group>
      </Stack>
      <Group gap="xs" wrap="nowrap">
        <Badge
          size="lg"
          color={
            isCommitmentEndingSoon(entry.daysLeftInCommitment)
              ? "urgent"
              : "muted"
          }
          leftSection={<IconClock size={14} aria-hidden />}
        >
          {formatCount(entry.daysLeftInCommitment, {
            one: "day",
            other: "days",
          })}{" "}
          left
        </Badge>
        <Badge size="lg" variant="outline" color="muted">
          Score {entry.activationScore}
        </Badge>
      </Group>
    </Group>
  );
};

// What to say, with the reason's icon. An explanation that quotes figures stays on the card; the
// others show on hover and to screen readers.
const CallListReasons = ({
  reasons,
}: {
  readonly reasons: CallListEntry["reasons"];
}) => (
  <Stack gap="xs">
    {reasons.map((reason) => {
      const ReasonIcon = reasonIconOf(reason.code);

      return (
        <Group key={reason.code} gap="sm" wrap="nowrap">
          <Tooltip label={reason.explanation} withArrow>
            <ThemeIcon color="muted" variant="light" size="md">
              <ReasonIcon size={iconSize} aria-hidden />
            </ThemeIcon>
          </Tooltip>
          <Stack gap={0} flex={1}>
            <Text>
              {reason.action}
              {isExplanationShown(reason.code) ? null : (
                <VisuallyHidden>. Why: {reason.explanation}</VisuallyHidden>
              )}
            </Text>
            {isExplanationShown(reason.code) ? (
              <Text size="sm" c="dimmed">
                {reason.explanation}
              </Text>
            ) : null}
          </Stack>
          <Text size="sm" c="dimmed">
            +{reason.weight}
          </Text>
        </Group>
      );
    })}
  </Stack>
);

const SimilarRestaurantsComparison = ({
  similarRestaurants,
}: {
  readonly similarRestaurants: CallListEntry["similarRestaurants"];
}) => {
  const { caption, medians } = describeSimilarRestaurants(similarRestaurants);

  return (
    <Stack gap="xs">
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
      {medians.map((median) => (
        <IconText key={median.key} icon={medianIcons[median.key]}>
          <Text span fw={600}>
            {median.value}
          </Text>{" "}
          {median.label}
        </IconText>
      ))}
    </Stack>
  );
};

const CallListCard = ({ entry }: { readonly entry: CallListEntry }) => (
  <Card>
    <Stack gap="md">
      <CallListCardHeader entry={entry} />
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, sm: 8 }}>
          <CallListReasons reasons={entry.reasons} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <SimilarRestaurantsComparison
            similarRestaurants={entry.similarRestaurants}
          />
        </Grid.Col>
      </Grid>
    </Stack>
  </Card>
);

export const useCallList = (persona: Persona) =>
  useQuery({
    queryKey: ["call-list", persona.id],
    queryFn: () =>
      executeGraphQL({ document: callListDocument, personaId: persona.id }),
  });

// The shape of a card, so the list does not jump when it arrives.
const CallListSkeleton = () => (
  <Stack gap="md" aria-busy aria-label="Loading the call list">
    {[1, 2, 3].map((placeholder) => (
      <Card key={placeholder}>
        <Stack gap="sm">
          <Skeleton height={20} width="40%" />
          <Skeleton height={12} width="60%" />
          <Skeleton height={12} mt="sm" />
          <Skeleton height={12} width="85%" />
          <Skeleton height={12} width="70%" />
        </Stack>
      </Card>
    ))}
  </Stack>
);

// The account manager's at-risk restaurants in call order, every one of them. The tab says how many.
export const CallList = ({ persona }: { readonly persona: Persona }) => {
  const callList = useCallList(persona);

  if (callList.isPending) {
    return <CallListSkeleton />;
  }
  if (callList.isError) {
    return (
      <Alert color="danger" title="The call list could not be loaded">
        {callList.error.message}
      </Alert>
    );
  }

  const entries = callList.data.callList;

  return entries.length === 0 ? (
    <Text c="dimmed">No restaurant of your portfolio is at risk.</Text>
  ) : (
    <Stack gap="md">
      {entries.map((entry) => (
        <CallListCard key={entry.restaurant.id} entry={entry} />
      ))}
    </Stack>
  );
};
