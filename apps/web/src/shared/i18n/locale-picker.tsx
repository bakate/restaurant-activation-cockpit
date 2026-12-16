import { SegmentedControl } from "@workspace/ui/core";

import { useI18n } from "./i18n";
import { isLocale, locales } from "./locales";

// Each locale under its own name, so a visitor finds theirs whatever the current one.
export const LocalePicker = () => {
  const { locale, setLocale, t } = useI18n();

  return (
    <SegmentedControl
      size="xs"
      aria-label={t.localePicker.label}
      value={locale}
      onChange={(value) => {
        if (isLocale(value)) {
          setLocale(value);
        }
      }}
      data={locales.map((option) => ({
        value: option,
        label: option.toUpperCase(),
        title: t.localeNames[option],
      }))}
    />
  );
};
