// French for Tablée's account managers, English for the demo's visitors (ADR 0006). A new locale
// is one entry here and one catalog: the compiler lists the rest.
export const locales = ["fr", "en"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "fr";

// The Intl locale behind each: dates, numbers and plurals follow the market, not the browser.
export const intlLocales = {
  fr: "fr-FR",
  en: "en-GB",
} as const satisfies Record<Locale, string>;

export const isLocale = (value: string): value is Locale =>
  (locales as ReadonlyArray<string>).includes(value);
