import { useQuery } from "@tanstack/react-query";
import { Alert, Text } from "@workspace/ui/core";
import { graphql } from "#src/generated/graphql/index";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const dataFreshnessDocument = graphql(`
  query DataFreshness {
    dataFreshness {
      syncedAt
      asOfDay
      isStale
    }
  }
`);

// The date of the data on every view, and a banner past 36 hours: a restaurant may already have
// fixed what a reason says.
export const DataFreshness = ({ persona }: { readonly persona: Persona }) => {
  const { t } = useI18n();
  const freshness = useQuery({
    queryKey: ["data-freshness", persona.id],
    queryFn: () =>
      executeGraphQL({
        document: dataFreshnessDocument,
        personaId: persona.id,
      }),
  });

  if (freshness.data === undefined) {
    return null;
  }

  const { dataFreshness } = freshness.data;

  if (dataFreshness === null) {
    return (
      <Alert color="warning" title={t.dataFreshness.noDataTitle}>
        {t.dataFreshness.noDataBody}
      </Alert>
    );
  }

  const description = t.dataFreshness.description(dataFreshness);

  return dataFreshness.isStale ? (
    <Alert color="warning" title={t.dataFreshness.staleTitle}>
      {description} {t.dataFreshness.staleBody}
    </Alert>
  ) : (
    <Text size="sm" c="dimmed">
      {description}
    </Text>
  );
};
