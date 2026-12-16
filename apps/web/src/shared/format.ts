import { intlLocales, type Locale } from "./i18n/locales";

export type Noun = { readonly one: string; readonly other: string };

export type Format = {
  // "1 réservation honorée", "2 réservations honorées": the noun follows the count.
  readonly count: (count: number, noun: Noun) => string;
  // At most one decimal, with the locale's separator: medians and expected counts.
  readonly number: (value: number) => string;
  // A day of the data ("2026-05-30") is a calendar day, not an instant: read and written in UTC
  // so no time zone moves it to the day before.
  readonly day: (day: string) => string;
  // An instant, in Paris time: the time of the market's nightly batch.
  readonly instant: (instant: string) => string;
  // A rate between 0 and 1, as a percentage with at most one decimal: "65 %", "35.7%".
  readonly percent: (rate: number) => string;
  // The month of a cohort, from its first day ("2027-02-01"): "février 2027".
  readonly month: (firstDay: string) => string;
  // The same month where room is short, on a chart's axis: "févr. 2027".
  readonly shortMonth: (firstDay: string) => string;
};

export const createFormat = (locale: Locale): Format => {
  const intlLocale = intlLocales[locale];
  const pluralRules = new Intl.PluralRules(intlLocale);
  const numberFormat = new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 1,
  });
  const dayFormat = new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const percentFormat = new Intl.NumberFormat(intlLocale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const monthFormat = new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const shortMonthFormat = new Intl.DateTimeFormat(intlLocale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const instantFormat = new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  });

  return {
    count: (count, noun) =>
      `${numberFormat.format(count)} ${pluralRules.select(count) === "one" ? noun.one : noun.other}`,
    number: (value) => numberFormat.format(value),
    day: (day) => dayFormat.format(new Date(`${day}T00:00:00Z`)),
    instant: (instant) => instantFormat.format(new Date(instant)),
    percent: (rate) => percentFormat.format(rate),
    month: (firstDay) => monthFormat.format(new Date(`${firstDay}T00:00:00Z`)),
    shortMonth: (firstDay) =>
      shortMonthFormat.format(new Date(`${firstDay}T00:00:00Z`)),
  };
};
