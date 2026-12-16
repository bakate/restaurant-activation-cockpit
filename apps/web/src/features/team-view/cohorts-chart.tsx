import { ChartTooltip, LineChart } from "@workspace/ui/charts";
import { Box, Text } from "@workspace/ui/core";
import { useId } from "react";

import { useI18n } from "../../shared/i18n/i18n";

export type ChartedCohort = {
  readonly cohortMonth: string;
  readonly activationRate: number;
  readonly isProvisional: boolean;
};

type ChartPoint = ChartedCohort & {
  readonly final: number | null;
  readonly provisional: number | null;
};

// A series is one stroke: a final rate is solid, a provisional one dashed. The dashed series also
// holds the last final rate before it, so the dashed segment starts where the solid line ends.
const chartPointsOf = (
  latestFirst: ReadonlyArray<ChartedCohort>,
): Array<ChartPoint> => {
  const oldestFirst = latestFirst.toReversed();

  return oldestFirst.map((cohort, index) => ({
    ...cohort,
    final: cohort.isProvisional ? null : cohort.activationRate,
    provisional:
      cohort.isProvisional || oldestFirst[index + 1]?.isProvisional === true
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
      entry.dataKey ===
      (entry.payload?.isProvisional === true ? "provisional" : "final"),
  );

// The north star's target, "up, month over month", read at a glance. The chart is a picture for
// sighted visitors: a screen reader hears its caption, and reads every figure in the table below.
export const CohortsChart = ({
  cohorts,
}: {
  readonly cohorts: ReadonlyArray<ChartedCohort>;
}) => {
  const { t, format } = useI18n();
  const captionId = useId();
  const series = [
    {
      name: "final",
      label: t.cohorts.chart.series.final,
      color: "var(--mantine-primary-color-filled)",
    },
    {
      name: "provisional",
      label: t.cohorts.chart.series.provisional,
      color: "muted.6",
      strokeDasharray: "6 4",
    },
  ];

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
          withLegend
          // Hidden from a screen reader, the chart must not take the keyboard's focus either.
          accessibilityLayer={false}
          valueFormatter={format.percent}
          yAxisProps={{ domain: [0, 1], width: 56 }}
          xAxisProps={{ tickFormatter: format.shortMonth }}
          tooltipProps={{
            content: ({ label, payload }) => (
              <ChartTooltip
                label={format.month(String(label))}
                payload={entriesOfItsOwnSeries(payload)}
                series={series}
                valueFormatter={format.percent}
              />
            ),
          }}
        />
      </Box>
      <Text component="figcaption" id={captionId} size="xs" c="dimmed" mt="xs">
        {t.cohorts.chart.caption}
      </Text>
    </Box>
  );
};
