import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Card,
  Divider,
  Grid,
  Group,
  SegmentedControl,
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
  IconBellRinging,
  IconCalendarEvent,
  IconCalendarWeek,
  IconCircleCheck,
  IconClock,
  IconMapPin,
  IconPhoto,
  IconUsers,
} from "@workspace/ui/icons";
import { type ReactNode, useState } from "react";
import type { CallListQuery } from "#src/generated/graphql/graphql";
import { graphql } from "#src/generated/graphql/index";
import { ProvisionalBadge } from "#src/shared/activation/activation-state-badge.tsx";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";
import {
  type CallListFilter,
  callListFilters,
  countByFilter,
  filterCallList,
} from "./call-list-filter";
import { isCommitmentEndingSoon } from "./commitment";
import { EmailDraft } from "./drafts/email-draft.tsx";
import { PastFollowUps } from "./follow-ups/past-follow-ups.tsx";
import { RecordFollowUp } from "./follow-ups/record-follow-up.tsx";
import { describeReason } from "./reasons";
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
        __typename
        code
        weight
        explanation
        action
        ... on BookingPaceBelowTrajectoryReason {
          seatedBookingCount
          expectedSeatedBookingCount
          daysIntoWindow
          activationSeatedBookingThreshold
          activationWindowDays
        }
        ... on ProvisionalActivationLostReason {
          seatedBookingCount
          lateNoShowCount
          activationSeatedBookingThreshold
        }
      }
      isFollowUpOverdue
      followUps {
        id
        type
        outcome
        note
        followedUpAt
        accountManagerName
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
  const { t } = useI18n();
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
            {t.callList.liveFor(restaurant.daysSinceLive)}
          </IconText>
          <IconText icon={IconUsers}>
            {t.callList.seatedBookings(restaurant.seatedBookingCount)}
          </IconText>
          {restaurant.isActivationProvisional ? <ProvisionalBadge /> : null}
        </Group>
      </Stack>
      <Group gap="xs" wrap="nowrap">
        {entry.isFollowUpOverdue ? (
          <Tooltip label={t.followUps.overdueHint} withArrow>
            <Badge
              size="lg"
              color="warning"
              leftSection={<IconBellRinging size={14} aria-hidden />}
            >
              {t.followUps.overdue}
            </Badge>
          </Tooltip>
        ) : null}
        <Badge
          size="lg"
          color={
            isCommitmentEndingSoon(entry.daysLeftInCommitment)
              ? "urgent"
              : "muted"
          }
          leftSection={<IconClock size={14} aria-hidden />}
        >
          {t.callList.daysLeft(entry.daysLeftInCommitment)}
        </Badge>
        <Badge size="lg" variant="outline" color="muted">
          {t.callList.score(entry.activationScore)}
        </Badge>
      </Group>
    </Group>
  );
};

// What to say, with the reason's icon, in the visitor's language. An explanation that quotes
// figures stays on the card; the others show on hover and to screen readers.
const CallListReasons = ({
  reasons,
}: {
  readonly reasons: CallListEntry["reasons"];
}) => {
  const { t } = useI18n();

  return (
    <Stack gap="xs">
      {reasons.map((reason) => {
        const {
          icon: ReasonIcon,
          action,
          explanation,
          showsExplanation,
        } = describeReason(reason, t);

        return (
          <Group key={reason.code} gap="sm" wrap="nowrap">
            <Tooltip label={explanation} withArrow>
              <ThemeIcon color="muted" variant="light" size="md">
                <ReasonIcon size={iconSize} aria-hidden />
              </ThemeIcon>
            </Tooltip>
            <Stack gap={0} flex={1}>
              <Text>
                {action}
                {showsExplanation ? null : (
                  <VisuallyHidden>
                    {". "}
                    {t.callList.why}
                    {explanation}
                  </VisuallyHidden>
                )}
              </Text>
              {showsExplanation ? (
                <Text size="sm" c="dimmed">
                  {explanation}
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
};

const SimilarRestaurantsComparison = ({
  similarRestaurants,
}: {
  readonly similarRestaurants: CallListEntry["similarRestaurants"];
}) => {
  const { t } = useI18n();
  const { caption, medians } = describeSimilarRestaurants(
    similarRestaurants,
    t,
  );

  return (
    <Stack gap="xs">
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
      {medians.map((median) => (
        <IconText key={median.key} icon={medianIcons[median.key]}>
          {median.text}
        </IconText>
      ))}
    </Stack>
  );
};

const CallListCard = ({
  entry,
  persona,
  onFollowUpRecorded,
}: {
  readonly entry: CallListEntry;
  readonly persona: Persona;
  readonly onFollowUpRecorded: () => Promise<unknown>;
}) => (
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
      <Divider />
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <PastFollowUps followUps={entry.followUps} />
        <Group gap="xs" wrap="nowrap">
          <EmailDraft persona={persona} restaurant={entry.restaurant} />
          <RecordFollowUp
            persona={persona}
            restaurant={entry.restaurant}
            onRecorded={onFollowUpRecorded}
          />
        </Group>
      </Group>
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
const CallListSkeleton = ({ label }: { readonly label: string }) => (
  <Stack gap="md" aria-busy aria-label={label}>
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

const isCallListFilter = (value: string): value is CallListFilter =>
  callListFilters.some((filter) => filter === value);

// The account manager's at-risk restaurants in call order, every one of them. The tab says how
// many. It opens on the overdue ones: "this week" means the calls still owed.
export const CallList = ({ persona }: { readonly persona: Persona }) => {
  const { t } = useI18n();
  const [filter, setFilter] = useState<CallListFilter>("overdue");
  const callList = useCallList(persona);

  if (callList.isPending) {
    return <CallListSkeleton label={t.callList.loading} />;
  }
  if (callList.isError) {
    return (
      <LoadFailure
        title={t.callList.loadError}
        error={callList.error}
        onRetry={() => void callList.refetch()}
      />
    );
  }

  const entries = callList.data.callList;

  if (entries.length === 0) {
    return (
      <EmptyMessage
        icon={IconCircleCheck}
        title={t.callList.emptyTitle}
        description={t.callList.emptyBody}
      />
    );
  }

  const counts = countByFilter(entries);
  const shownEntries = filterCallList(entries, filter);

  return (
    <Stack gap="md">
      <SegmentedControl
        aria-label={t.callList.filterLabel}
        value={filter}
        onChange={(value) => {
          if (isCallListFilter(value)) {
            setFilter(value);
          }
        }}
        data={callListFilters.map((option) => ({
          value: option,
          label: `${t.callList.filters[option]} ${counts[option]}`,
        }))}
        style={{ alignSelf: "flex-start" }}
      />
      {shownEntries.length === 0 ? (
        <EmptyMessage
          icon={IconCircleCheck}
          title={t.callList.noOverdueTitle}
          description={t.callList.noOverdueBody}
        />
      ) : (
        shownEntries.map((entry) => (
          <CallListCard
            key={entry.restaurant.id}
            entry={entry}
            persona={persona}
            // A follow-up clears its reason and badge and reorders the list: read it again.
            onFollowUpRecorded={() => callList.refetch()}
          />
        ))
      )}
    </Stack>
  );
};
