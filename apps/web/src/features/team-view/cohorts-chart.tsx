import { ChartTooltip, LineChart } from "@workspace/ui/charts";
// With the chart, not with the cockpit: the cohorts tab loads both lazily.
import "@workspace/ui/charts.css";
import { Box, Text } from "@workspace/ui/core";
import { useId } from "react";

import { useI18n } from "#src/shared/i18n/i18n.tsx";

export type ChartedCohort = {
  readonly cohortMonth: string;
  readonly activationRate: number;
  readonly isProvisional: boolean;
};

// Each state of a rate is a series of the chart, and a key of its points.
type RateState = "final" | "provisional";

const rateStateOf = (cohort: ChartedCohort): RateState =>
  cohort.isProvisional ? "provisional" : "final";

type ChartPoint = ChartedCohort & Record<RateState, number | null>;

// A series is one stroke: a final rate is solid, a provisional one dashed. The last final rate
// before a provisional one is in both series, so the dashed segment starts where the solid ends.
// The chart reads left to right, oldest month first, whatever order the cohorts come in: a
// cohort's month is its first day, an ISO date, so its text sorts in time order.
const chartPointsOf = (
  cohorts: ReadonlyArray<ChartedCohort>,
): Array<ChartPoint> => {
  const oldestFirst = cohorts.toSorted((cohort, otherCohort) =>
    cohort.cohortMonth.localeCompare(otherCohort.cohortMonth),
  );
  const startsTheDashedSegment = (index: number): boolean =>
    oldestFirst[index + 1]?.isProvisional === true;

  return oldestFirst.map((cohort, index) => ({
    ...cohort,
    final: cohort.isProvisional ? null : cohort.activationRate,
    provisional:
      cohort.isProvisional || startsTheDashedSegment(index)
        ? cohort.activationRate
        : null,
  }));
};

type TooltipEntry = {
  readonly dataKey?: unknown;
  readonly payload?: ChartPoint;
};

// The point where both series meet is in each: the tooltip names it once, by its own state.
const entriesOfItsOwnSeries = (
  payload: ReadonlyArray<TooltipEntry> | undefined,
): Array<TooltipEntry> =>
  (payload ?? []).filter(
    (entry) =>
      entry.payload !== undefined &&
      entry.dataKey === rateStateOf(entry.payload),
  );

// A provisional point is hollow: alone, with no dashed segment to it, it still reads provisional.
const strokeOf = {
  final: { color: "var(--mantine-primary-color-filled)" },
  provisional: { color: "muted.6", strokeDasharray: "6 4" },
} as const satisfies Record<
  RateState,
  { readonly color: string; readonly strokeDasharray?: string }
>;

// The north star's target, "up, month over month", read at a glance. The chart is a picture for
// sighted visitors: a screen reader hears its caption, and reads every figure in the table below.
export const CohortsChart = ({
  cohorts,
}: {
  readonly cohorts: ReadonlyArray<ChartedCohort>;
}) => {
  const { t, format } = useI18n();
  const captionId = useId();
  const series = (["final", "provisional"] as const).map((rateState) => ({
    name: rateState,
    label: t.cohorts.chart.series[rateState],
    ...strokeOf[rateState],
  }));

  return (
    <Box component="figure" m={0} aria-labelledby={captionId}>
      <Box aria-hidden>
        <LineChart
          h={220}
          data={chartPointsOf(cohorts)}
          dataKey="cohortMonth"
          series={series}
          curveType="linear"
          connectNulls={false}
          lineProps={(line) =>
            line.name === "provisional"
              ? { dot: { fill: "var(--mantine-color-body)", strokeWidth: 2 } }
              : {}
          }
          withLegend
          // Hidden from a screen reader, the chart must not take the keyboard's focus either.
          accessibilityLayer={false}
          valueFormatter={format.percent}
          // Around the rates, not from 0: a change of a few points must show.
          yAxisProps={{ domain: ["auto", "auto"], width: 56 }}
          xAxisProps={{ tickFormatter: format.shortMonth }}
          tooltipProps={{
            // Recharts renders the tooltip before any point is hovered, with no month yet.
            content: ({ label, payload }) =>
              typeof label === "string" ? (
                <ChartTooltip
                  label={format.month(label)}
                  payload={entriesOfItsOwnSeries(payload)}
                  series={series}
                  valueFormatter={format.percent}
                />
              ) : null,
          }}
        />
      </Box>
      <Text component="figcaption" id={captionId} size="xs" c="dimmed" mt="xs">
        {t.cohorts.chart.caption}
      </Text>
    </Box>
  );
};
