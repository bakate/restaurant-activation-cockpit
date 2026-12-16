import {
  Group,
  Stat,
  type StatProps,
  VisuallyHidden,
} from "@workspace/ui/core";
import type { Icon } from "@workspace/ui/icons";
import { useId } from "react";

import { useI18n } from "../i18n/i18n";

export type FigureChange = {
  // The change from the previous figure, in the unit of the figure: a rate's change is a rate.
  readonly value: number;
  readonly format: (change: number) => string;
  // A change still able to move is not colored as an improvement or a decline.
  readonly isProvisional: boolean;
};

// A figure of the cockpit, on Mantine's Stat: its value and its change are written by the
// catalogs' format, never by Mantine's own separators, and its label names it for a screen
// reader, which Stat's plain blocks alone do not (ADR 0006).
export const Figure = ({
  label,
  isLabelHidden = false,
  icon: FigureIcon,
  value,
  format,
  color = "bright",
  size = "md",
  change,
}: {
  readonly label: string;
  // In a table, the column header shows the label: the figure keeps it for a screen reader only.
  readonly isLabelHidden?: boolean;
  readonly icon?: Icon;
  readonly value: number;
  readonly format: (value: number) => string;
  readonly color?: StatProps["color"];
  readonly size?: StatProps["size"];
  readonly change?: FigureChange | undefined;
}) => {
  const { t } = useI18n();
  const labelId = useId();

  return (
    <Stat
      role="group"
      aria-labelledby={labelId}
      size={size}
      attributes={{ label: { id: labelId } }}
      label={
        isLabelHidden ? (
          <VisuallyHidden>{label}</VisuallyHidden>
        ) : (
          <Group gap={4} wrap="nowrap" c="dimmed" component="span">
            {FigureIcon === undefined ? null : (
              <FigureIcon size={14} aria-hidden />
            )}
            <span>{label}</span>
          </Group>
        )
      }
      value={value}
      formatter={(figure) => format(Number(figure))}
      color={color}
      {...(change === undefined
        ? {}
        : {
            diff: change.value,
            diffFormatter: change.format,
            diffLabels: change.isProvisional
              ? t.figures.provisionalChange
              : t.figures.change,
            positiveDirection: change.isProvisional ? "none" : "up",
          })}
      style={{ fontVariantNumeric: "tabular-nums" }}
    />
  );
};
