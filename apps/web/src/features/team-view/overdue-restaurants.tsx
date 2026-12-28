import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Drawer,
  Skeleton,
  Stack,
  Table,
  Text,
} from "@workspace/ui/core";
import { IconCircleCheck } from "@workspace/ui/icons";
import { graphql } from "#src/generated/graphql/index";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const overdueRestaurantsDocument = graphql(`
  query OverdueRestaurants($accountManagerId: ID!) {
    overdueRestaurants(accountManagerId: $accountManagerId) {
      __typename
      ... on OverdueRestaurants {
        restaurants {
          activationScore
          daysLeftInCommitment
          restaurant {
            id
            name
            city
          }
          followUps {
            id
            type
            outcome
            followedUpAt
            accountManagerName
          }
        }
      }
    }
  }
`);

export type OpenedAccountManager = {
  readonly id: string;
  readonly name: string;
};

const OverdueRestaurantsContent = ({
  persona,
  accountManager,
}: {
  readonly persona: Persona;
  readonly accountManager: OpenedAccountManager;
}) => {
  const { t } = useI18n();
  const overdueRestaurants = useQuery({
    queryKey: ["overdue-restaurants", persona.id, accountManager.id],
    queryFn: () =>
      executeGraphQL({
        document: overdueRestaurantsDocument,
        variables: { accountManagerId: accountManager.id },
        personaId: persona.id,
      }),
  });

  if (overdueRestaurants.isPending) {
    return (
      <Stack gap="sm" aria-busy aria-label={t.overdueRestaurants.loading}>
        {[1, 2, 3].map((placeholder) => (
          <Skeleton key={placeholder} height={32} />
        ))}
      </Stack>
    );
  }
  if (overdueRestaurants.isError) {
    return (
      <LoadFailure
        title={t.overdueRestaurants.loadError}
        error={overdueRestaurants.error}
        onRetry={() => void overdueRestaurants.refetch()}
      />
    );
  }

  const result = overdueRestaurants.data.overdueRestaurants;

  if (result.__typename === "AccountManagerNotInTeam") {
    return <Text c="dimmed">{t.overdueRestaurants.notInTeam}</Text>;
  }
  if (result.restaurants.length === 0) {
    return (
      <EmptyMessage
        icon={IconCircleCheck}
        title={t.overdueRestaurants.emptyTitle}
        description={t.overdueRestaurants.emptyBody}
      />
    );
  }

  return (
    <Table.ScrollContainer minWidth={560}>
      <Table verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t.overdueRestaurants.columns.restaurant}</Table.Th>
            <Table.Th ta="right">{t.overdueRestaurants.columns.score}</Table.Th>
            <Table.Th>{t.overdueRestaurants.columns.daysLeft}</Table.Th>
            <Table.Th>{t.overdueRestaurants.columns.lastFollowUp}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {result.restaurants.map(
            ({
              restaurant,
              activationScore,
              daysLeftInCommitment,
              followUps,
            }) => {
              // The latest first: the API orders them.
              const [lastFollowUp] = followUps;

              return (
                <Table.Tr key={restaurant.id}>
                  <Table.Td>
                    <Text fw={500}>{restaurant.name}</Text>
                    <Text size="sm" c="dimmed">
                      {restaurant.city}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">{activationScore}</Table.Td>
                  <Table.Td>
                    <Badge color="muted" variant="light">
                      {t.callList.daysLeft(daysLeftInCommitment)}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      {lastFollowUp === undefined
                        ? t.overdueRestaurants.neverFollowedUp
                        : t.followUps.summary(lastFollowUp)}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              );
            },
          )}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
};

// The drill-down of the team view: the overdue restaurants of one account manager, in the order of
// their call list, each with its last follow-up, so the team lead knows whom to ask about.
export const OverdueRestaurants = ({
  persona,
  accountManager,
  onClose,
}: {
  readonly persona: Persona;
  readonly accountManager: OpenedAccountManager | undefined;
  readonly onClose: () => void;
}) => {
  const { t } = useI18n();

  return (
    <Drawer
      opened={accountManager !== undefined}
      onClose={onClose}
      position="right"
      size="xl"
      title={
        accountManager === undefined
          ? undefined
          : t.overdueRestaurants.title(accountManager.name)
      }
      closeButtonProps={{ "aria-label": t.overdueRestaurants.close }}
    >
      {accountManager === undefined ? null : (
        <OverdueRestaurantsContent
          persona={persona}
          accountManager={accountManager}
        />
      )}
    </Drawer>
  );
};
