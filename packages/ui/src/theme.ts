import {
  Badge,
  Card,
  type CSSVariablesResolver,
  createTheme,
  DEFAULT_THEME,
  type DefaultMantineColor,
  defaultVariantColorsResolver,
  type MantineColorsTuple,
  Table,
  type VariantColorsResolver,
} from "@mantine/core";

// The brand: a dark green, far from the red that says "act now".
const forest: MantineColorsTuple = [
  "#e9f6ef",
  "#d6eadf",
  "#aad4bd",
  "#7bbd98",
  "#55a979",
  "#3c9d66",
  "#2d965b",
  "#1e824a",
  "#127440",
  "#006433",
];

// What a color means, not what it looks like: components name an intent, never a hue.
// The list is literal so the type does not depend on the theme it augments.
const intents = ["danger", "muted", "success", "urgent", "warning"] as const;

export type Intent = (typeof intents)[number];

const intentColors: Record<Intent, MantineColorsTuple> = {
  danger: DEFAULT_THEME.colors.red,
  muted: DEFAULT_THEME.colors.gray,
  success: forest,
  urgent: DEFAULT_THEME.colors.red,
  warning: DEFAULT_THEME.colors.orange,
};

// Mantine's dimmed text is about 3.3:1 on white and 4:1 on a dark card: below WCAG AA for the
// small text that carries metadata. One shade darker (light) and lighter (dark) clears 4.5:1.
export const cssVariablesResolver: CSSVariablesResolver = (theme) => ({
  variables: {},
  light: { "--mantine-color-dimmed": theme.colors.gray[7] },
  dark: { "--mantine-color-dimmed": theme.colors.dark[1] },
});

// Mantine's light variant of a neutral palette turns into a black block on a dark card. Muted
// surfaces use the scheme's own default surface instead, readable on both schemes.
const variantColorResolver: VariantColorsResolver = (input) =>
  input.color === "muted" && input.variant === "light"
    ? {
        background: "var(--mantine-color-default-hover)",
        hover: "var(--mantine-color-default-hover)",
        color: "var(--mantine-color-text)",
        border: "none",
      }
    : defaultVariantColorsResolver(input);

export const theme = createTheme({
  variantColorResolver,
  colors: { forest, ...intentColors },
  primaryColor: "forest",
  primaryShade: { light: 8, dark: 6 },
  defaultRadius: "md",
  cursorType: "pointer",
  headings: { fontWeight: "650" },
  components: {
    Badge: Badge.extend({
      defaultProps: { variant: "light", radius: "sm" },
      styles: { label: { textTransform: "none" } },
    }),
    // Figures in a column line up digit under digit.
    Table: Table.extend({
      styles: { td: { fontVariantNumeric: "tabular-nums" } },
    }),
    Card: Card.extend({ defaultProps: { withBorder: true, padding: "lg" } }),
  },
});

// Module augmentation is the one place an `interface` is required: it merges into Mantine's.
type ThemeColor = DefaultMantineColor | "forest" | Intent;

declare module "@mantine/core" {
  export interface MantineThemeColorsOverride {
    colors: Record<ThemeColor, MantineColorsTuple>;
  }
}
