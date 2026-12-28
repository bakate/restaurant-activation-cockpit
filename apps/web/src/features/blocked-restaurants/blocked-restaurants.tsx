import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Group,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from "@workspace/ui/core";
import { IconConfetti } from "@workspace/ui/icons";
import { graphql } from "#src/generated/graphql/index";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const blockedRestaurantsDocument = graphql(`
  query BlockedRestaurants {
    blockedRestaurants {
      id
      name
      city
      signedOn
      daysSinceSignature
      missingItems
    }
  }
`);

export const useBlockedRestaurants = (persona: Persona) =>
  useQuery({
    queryKey: ["blocked-restaurants", persona.id],
    queryFn: () =>
      executeGraphQL({
        document: blockedRestaurantsDocument,
        personaId: persona.id,
      }),
  });

// What the onboarding team reads: the signed restaurants not live 14 days after their signature,
// the longest wait first, as the API orders them, and what each still misses. Read only: the
// onboarding team fixes them in the back-office.
export const BlockedRestaurants = ({
  persona,
}: {
  readonly persona: Persona;
}) => {
  const { t, format } = useI18n();
  const blockedRestaurants = useBlockedRestaurants(persona);

  if (blockedRestaurants.isPending) {
    return (
      <Stack gap="sm" aria-busy aria-label={t.blockedRestaurants.loading}>
        {[1, 2, 3, 4, 5, 6].map((placeholder) => (
          <Skeleton key={placeholder} height={28} />
        ))}
      </Stack>
    );
  }
  if (blockedRestaurants.isError) {
    return (
      <LoadFailure
        title={t.blockedRestaurants.loadError}
        error={blockedRestaurants.error}
        onRetry={() => void blockedRestaurants.refetch()}
      />
    );
  }

  const restaurants = blockedRestaurants.data.blockedRestaurants;

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Title order={2} size="h3">
          {t.blockedRestaurants.title(restaurants.length)}
        </Title>
        <Text size="sm" c="dimmed">
          {t.blockedRestaurants.intro}
        </Text>
      </Stack>
      {restaurants.length === 0 ? (
        <EmptyMessage
          icon={IconConfetti}
          title={t.blockedRestaurants.emptyTitle}
          description={t.blockedRestaurants.emptyBody}
        />
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t.blockedRestaurants.columns.restaurant}</Table.Th>
                <Table.Th>{t.blockedRestaurants.columns.city}</Table.Th>
                <Table.Th>{t.blockedRestaurants.columns.signedOn}</Table.Th>
                <Table.Th ta="right">
                  {t.blockedRestaurants.columns.daysSinceSignature}
                </Table.Th>
                <Table.Th>{t.blockedRestaurants.columns.missing}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {restaurants.map((restaurant) => (
                <Table.Tr key={restaurant.id}>
                  <Table.Td fw={500}>{restaurant.name}</Table.Td>
                  <Table.Td>{restaurant.city}</Table.Td>
                  <Table.Td>{format.day(restaurant.signedOn)}</Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: "nowrap" }}>
                    {t.blockedRestaurants.daysSinceSignature(
                      restaurant.daysSinceSignature,
                    )}
                  </Table.Td>
                  <Table.Td>
                    {restaurant.missingItems.length === 0 ? (
                      <Text size="sm" c="dimmed">
                        {t.blockedRestaurants.nothingMissing}
                      </Text>
                    ) : (
                      <Group gap={6}>
                        {restaurant.missingItems.map((item) => (
                          <Badge key={item} color="warning" variant="light">
                            {t.blockedRestaurants.items[item]}
                          </Badge>
                        ))}
                      </Group>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
};
