import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Box,
  Button,
  Card,
  Group,
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@workspace/ui/core";
import {
  IconAlertTriangle,
  IconBellRinging,
  IconChevronRight,
  IconCircleCheck,
  IconPhoneCheck,
} from "@workspace/ui/icons";
import { useState } from "react";
import { graphql } from "#src/generated/graphql/index";
import { LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { Figure } from "#src/shared/figure/figure.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";
import {
  type OpenedAccountManager,
  OverdueRestaurants,
} from "./overdue-restaurants";

const teamsDocument = graphql(`
  query Teams {
    teams {
      teamLead {
        id
        name
      }
      accountManagers {
        accountManager {
          id
          name
        }
        atRiskRestaurantCount
        followedUpWithin7DaysCount
        overdueRestaurantCount
      }
    }
  }
`);

export const useTeams = (persona: Persona) =>
  useQuery({
    queryKey: ["teams", persona.id],
    queryFn: () =>
      executeGraphQL({ document: teamsDocument, personaId: persona.id }),
  });

type Teams = NonNullable<ReturnType<typeof useTeams>["data"]>["teams"];

type AccountManagerFollowUps = Teams[number]["accountManagers"][number];

// One account manager at a glance: their call list, the share followed up within 7 days, and
// the way into their overdue restaurants.
const AccountManagerCard = ({
  followUps: {
    accountManager,
    atRiskRestaurantCount,
    followedUpWithin7DaysCount,
    overdueRestaurantCount,
  },
  onOpen,
}: {
  readonly followUps: AccountManagerFollowUps;
  readonly onOpen: (accountManager: OpenedAccountManager) => void;
}) => {
  const { t, format } = useI18n();
  const followedUpRate =
    atRiskRestaurantCount === 0
      ? undefined
      : followedUpWithin7DaysCount / atRiskRestaurantCount;

  return (
    <Card component="article" aria-label={accountManager.name}>
      <Stack gap="md" h="100%">
        <Group gap="sm" wrap="nowrap">
          {/* The name is right beside: the initials only help the eye find a card. */}
          <Avatar name={accountManager.name} color="initials" aria-hidden />
          <Text fw={600}>{accountManager.name}</Text>
        </Group>
        <SimpleGrid cols={3} spacing="xs">
          <Figure
            label={t.teamView.stats.atRisk}
            icon={IconAlertTriangle}
            value={atRiskRestaurantCount}
            format={format.number}
          />
          <Figure
            label={t.teamView.stats.followedUp}
            icon={IconPhoneCheck}
            value={followedUpWithin7DaysCount}
            format={format.number}
          />
          {/* An overdue figure above zero stands out: it is the one the team lead acts on. */}
          <Figure
            label={t.teamView.stats.overdue}
            icon={IconBellRinging}
            value={overdueRestaurantCount}
            format={format.number}
            color={overdueRestaurantCount > 0 ? "urgent" : "bright"}
          />
        </SimpleGrid>
        {followedUpRate === undefined ? (
          <Text size="sm" c="dimmed">
            {t.teamView.noAtRisk}
          </Text>
        ) : (
          <Stack gap={4}>
            {/* The caption says the rate: the bar only draws it. */}
            <Progress
              value={followedUpRate * 100}
              color="success"
              size="sm"
              aria-hidden
            />
            <Text size="sm" c="dimmed">
              {t.teamView.followedUpRate(followedUpRate)}
            </Text>
          </Stack>
        )}
        <Box mt="auto">
          {overdueRestaurantCount > 0 ? (
            <Button
              fullWidth
              color="urgent"
              variant="light"
              rightSection={<IconChevronRight size={16} aria-hidden />}
              aria-label={t.teamView.openOverdue(
                accountManager.name,
                overdueRestaurantCount,
              )}
              onClick={() => onOpen(accountManager)}
            >
              {t.teamView.showOverdue(overdueRestaurantCount)}
            </Button>
          ) : followedUpRate === undefined ? null : (
            <Group gap={6} c="dimmed">
              <IconCircleCheck size={16} aria-hidden />
              <Text size="sm">{t.callList.noOverdueTitle}</Text>
            </Group>
          )}
        </Box>
      </Stack>
    </Card>
  );
};

// The usage metric of each account manager of the teams the persona manages, one card each, in a
// grid per team: a team lead has one, the head of sales both. An overdue count opens those restaurants.
export const TeamFollowUps = ({ persona }: { readonly persona: Persona }) => {
  const { t } = useI18n();
  const teams = useTeams(persona);
  const [openedAccountManager, setOpenedAccountManager] =
    useState<OpenedAccountManager>();

  if (teams.isPending) {
    return (
      <SimpleGrid
        cols={{ base: 1, xs: 2, md: 3 }}
        aria-busy
        aria-label={t.teamView.loading}
      >
        {[1, 2, 3, 4, 5, 6].map((placeholder) => (
          <Skeleton key={placeholder} height={190} />
        ))}
      </SimpleGrid>
    );
  }
  if (teams.isError) {
    return (
      <LoadFailure
        title={t.teamView.loadError}
        error={teams.error}
        onRetry={() => void teams.refetch()}
      />
    );
  }

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        {t.teamView.intro}
      </Text>
      {teams.data.teams.map((team) => (
        <Stack key={team.teamLead.id} gap="sm" component="section">
          {/* A team lead's one team is theirs, named in the header already: only the head of
              sales needs to tell the teams apart. */}
          {teams.data.teams.length > 1 ? (
            <Title order={2} size="h4">
              {t.teamView.teamTitle(team.teamLead.name)}
            </Title>
          ) : null}
          <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="md">
            {team.accountManagers.map((followUps) => (
              <AccountManagerCard
                key={followUps.accountManager.id}
                followUps={followUps}
                onOpen={setOpenedAccountManager}
              />
            ))}
          </SimpleGrid>
        </Stack>
      ))}
      <OverdueRestaurants
        persona={persona}
        accountManager={openedAccountManager}
        onClose={() => setOpenedAccountManager(undefined)}
      />
    </Stack>
  );
};
