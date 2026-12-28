import { useQuery } from "@tanstack/react-query";
import { Skeleton, Stack, Table, Text } from "@workspace/ui/core";
import { IconDatabaseOff, IconShieldOff } from "@workspace/ui/icons";
import { graphql } from "#src/generated/graphql/index";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { Figure } from "#src/shared/figure/figure.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import type { Messages } from "#src/shared/i18n/fr";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const dataQualityDocument = graphql(`
  query QuarantineCounts {
    quarantineCounts {
      source
      quarantineReason
      quarantinedRecordCount
    }
  }
`);

type DataQualityMessages = Messages["dataQuality"];

// dbt's seeds name the sources and reasons: one the catalogs do not know yet shows its code.
const isKnown = <Entries extends object>(
  entries: Entries,
  code: string,
): code is Extract<keyof Entries, string> => Object.hasOwn(entries, code);

const sourceLabelOf = (messages: DataQualityMessages, source: string) =>
  isKnown(messages.sources, source) ? messages.sources[source] : source;

const reasonOf = (messages: DataQualityMessages, reason: string) =>
  isKnown(messages.reasons, reason)
    ? messages.reasons[reason]
    : { label: reason, hint: undefined };

// The records quarantined per source and reason: the restaurants missing from the cockpit, as a
// visible gap instead of a silent one (ADR 0003). dbt counts them; the reverse ETL syncs them. The
// date of the data is the data freshness's, above every view.
export const DataQuality = ({ persona }: { readonly persona: Persona }) => {
  const { t, format } = useI18n();
  const dataQuality = useQuery({
    queryKey: ["data-quality", persona.id],
    queryFn: () =>
      executeGraphQL({ document: dataQualityDocument, personaId: persona.id }),
  });

  if (dataQuality.isPending) {
    return (
      <Stack gap="sm" aria-busy aria-label={t.dataQuality.loading}>
        {[1, 2, 3, 4].map((placeholder) => (
          <Skeleton key={placeholder} height={28} />
        ))}
      </Stack>
    );
  }
  if (dataQuality.isError) {
    return (
      <LoadFailure
        title={t.dataQuality.loadError}
        error={dataQuality.error}
        onRetry={() => void dataQuality.refetch()}
      />
    );
  }
  const { quarantineCounts } = dataQuality.data;

  // The mart lists every reason even at zero: no count at all means no sync yet.
  if (quarantineCounts.length === 0) {
    return (
      <EmptyMessage
        icon={IconDatabaseOff}
        title={t.dataQuality.noDataTitle}
        description={t.dataQuality.noDataBody}
      />
    );
  }

  const quarantinedRecordCount = quarantineCounts.reduce(
    (total, count) => total + count.quarantinedRecordCount,
    0,
  );

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        {t.dataQuality.intro}
      </Text>
      <Figure
        label={t.dataQuality.total}
        icon={IconShieldOff}
        value={quarantinedRecordCount}
        format={format.number}
        color={quarantinedRecordCount === 0 ? "bright" : "warning"}
      />
      <Table.ScrollContainer minWidth={560}>
        <Table verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t.dataQuality.columns.source}</Table.Th>
              <Table.Th>{t.dataQuality.columns.reason}</Table.Th>
              <Table.Th ta="right">{t.dataQuality.columns.records}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {quarantineCounts.map(
              ({ source, quarantineReason, quarantinedRecordCount }) => {
                const reason = reasonOf(t.dataQuality, quarantineReason);

                return (
                  <Table.Tr key={`${source}:${quarantineReason}`}>
                    <Table.Td>{sourceLabelOf(t.dataQuality, source)}</Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {reason.label}
                      </Text>
                      {reason.hint === undefined ? null : (
                        <Text size="xs" c="dimmed">
                          {reason.hint}
                        </Text>
                      )}
                    </Table.Td>
                    {/* A reason at zero stays listed: the gap is known to be empty. */}
                    <Table.Td
                      ta="right"
                      c={quarantinedRecordCount === 0 ? "dimmed" : "bright"}
                    >
                      {format.number(quarantinedRecordCount)}
                    </Table.Td>
                  </Table.Tr>
                );
              },
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
};
