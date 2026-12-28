import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Group,
  Skeleton,
  Stack,
  Table,
  Text,
  Tooltip,
} from "@workspace/ui/core";
import { IconCalendarOff, IconHourglass } from "@workspace/ui/icons";
import { graphql } from "#src/generated/graphql/index";
import { EmptyMessage, LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { Figure, type FigureChange } from "#src/shared/figure/figure.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";
import { CohortsChart } from "./cohorts-chart";

const cohortsDocument = graphql(`
  query Cohorts {
    cohorts {
      cohortMonth
      liveRestaurantCount
      activationRate
      isProvisional
      thresholdValidation {
        activatedCount
        activatedChurnedCount
        activatedChurnRate
        notActivatedCount
        notActivatedChurnedCount
        notActivatedChurnRate
        churnRateGap
        isFinal
      }
    }
  }
`);

type Cohort = NonNullable<
  ReturnType<typeof useCohorts>["data"]
>["cohorts"][number];

// The north star's target is "up, month over month": each cohort against the one before it. A
// provisional rate can still move a lot (a cohort just opened is far below day 37): a change is
// shown only between two final rates.
const activationRateChangeOf = ({
  cohort,
  previousCohort,
  formatChange,
}: {
  readonly cohort: Cohort;
  readonly previousCohort: Cohort | undefined;
  readonly formatChange: FigureChange["format"];
}): FigureChange | undefined =>
  previousCohort === undefined ||
  cohort.isProvisional ||
  previousCohort.isProvisional
    ? undefined
    : {
        value: cohort.activationRate - previousCohort.activationRate,
        format: formatChange,
      };

export const useCohorts = (persona: Persona) =>
  useQuery({
    queryKey: ["cohorts", persona.id],
    queryFn: () =>
      executeGraphQL({ document: cohortsDocument, personaId: persona.id }),
  });

// The north star of each monthly cohort and, beside it, the check of the activation threshold:
// do not-activated restaurants churn more within 6 months than activated ones? dbt computes both.
export const Cohorts = ({ persona }: { readonly persona: Persona }) => {
  const { t, format } = useI18n();
  const cohorts = useCohorts(persona);

  if (cohorts.isPending) {
    return (
      <Stack gap="sm" aria-busy aria-label={t.cohorts.loading}>
        {[1, 2, 3, 4, 5, 6].map((placeholder) => (
          <Skeleton key={placeholder} height={28} />
        ))}
      </Stack>
    );
  }
  if (cohorts.isError) {
    return (
      <LoadFailure
        title={t.cohorts.loadError}
        error={cohorts.error}
        onRetry={() => void cohorts.refetch()}
      />
    );
  }
  if (cohorts.data.cohorts.length === 0) {
    return (
      <EmptyMessage
        icon={IconCalendarOff}
        title={t.cohorts.emptyTitle}
        description={t.cohorts.emptyBody}
      />
    );
  }

  const churnRateOf = ({
    rate,
    churnedCount,
    count,
  }: {
    readonly rate: number | null | undefined;
    readonly churnedCount: number;
    readonly count: number;
  }): string =>
    rate === null || rate === undefined
      ? t.cohorts.noRate
      : t.cohorts.churnRate({ rate, churnedCount, count });

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        {t.cohorts.intro}
      </Text>
      <CohortsChart cohorts={cohorts.data.cohorts} />
      <Table.ScrollContainer minWidth={900}>
        <Table verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t.cohorts.columns.cohort}</Table.Th>
              <Table.Th ta="right">{t.cohorts.columns.live}</Table.Th>
              <Table.Th>{t.cohorts.columns.activationRate}</Table.Th>
              <Table.Th ta="right">{t.cohorts.columns.activatedChurn}</Table.Th>
              <Table.Th ta="right">
                {t.cohorts.columns.notActivatedChurn}
              </Table.Th>
              <Table.Th ta="right">{t.cohorts.columns.gap}</Table.Th>
              <Table.Th>{t.cohorts.columns.validation}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          {/* A figure and its unit stay on one line: the table scrolls instead. */}
          <Table.Tbody style={{ whiteSpace: "nowrap" }}>
            {/* The latest cohort first: the previous cohort of each is the next row. */}
            {cohorts.data.cohorts.map((cohort, index) => {
              const {
                cohortMonth,
                liveRestaurantCount,
                activationRate,
                isProvisional,
                thresholdValidation: validation,
              } = cohort;

              return (
                <Table.Tr key={cohortMonth}>
                  <Table.Td fw={500}>{format.month(cohortMonth)}</Table.Td>
                  <Table.Td ta="right">{liveRestaurantCount}</Table.Td>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <Figure
                        label={t.cohorts.columns.activationRate}
                        isLabelHidden
                        size="sm"
                        value={activationRate}
                        format={format.percent}
                        change={activationRateChangeOf({
                          cohort,
                          previousCohort: cohorts.data.cohorts[index + 1],
                          formatChange: t.cohorts.activationRateChange,
                        })}
                      />
                      {isProvisional ? (
                        <Tooltip label={t.cohorts.provisionalHint} withArrow>
                          <Badge
                            color="muted"
                            variant="outline"
                            leftSection={
                              <IconHourglass size={14} aria-hidden />
                            }
                          >
                            {t.activation.provisional}
                          </Badge>
                        </Tooltip>
                      ) : null}
                    </Group>
                  </Table.Td>
                  <Table.Td ta="right">
                    {churnRateOf({
                      rate: validation.activatedChurnRate,
                      churnedCount: validation.activatedChurnedCount,
                      count: validation.activatedCount,
                    })}
                  </Table.Td>
                  <Table.Td ta="right">
                    {churnRateOf({
                      rate: validation.notActivatedChurnRate,
                      churnedCount: validation.notActivatedChurnedCount,
                      count: validation.notActivatedCount,
                    })}
                  </Table.Td>
                  <Table.Td ta="right">
                    {validation.churnRateGap === null ||
                    validation.churnRateGap === undefined
                      ? t.cohorts.noRate
                      : t.cohorts.gap(validation.churnRateGap)}
                  </Table.Td>
                  <Table.Td>
                    <Tooltip label={t.cohorts.validationHint} withArrow>
                      <Badge
                        color={validation.isFinal ? "success" : "muted"}
                        variant="light"
                      >
                        {validation.isFinal
                          ? t.cohorts.validation.final
                          : t.cohorts.validation.inProgress}
                      </Badge>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
};
