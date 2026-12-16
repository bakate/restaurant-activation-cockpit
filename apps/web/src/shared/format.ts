const pluralRules = new Intl.PluralRules("en-GB");

const medianFormat = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 1,
});

export type Noun = { readonly one: string; readonly other: string };

// "1 seated booking", "2 seated bookings": the noun follows the count.
export const formatCount = (count: number, noun: Noun): string =>
  `${count} ${pluralRules.select(count) === "one" ? noun.one : noun.other}`;

export const formatMedian = (value: number): string =>
  medianFormat.format(value);

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

// A day of the data ("2026-05-30") is a calendar day, not an instant: read and written in UTC so
// no time zone moves it to the day before.
export const formatDay = (day: string): string =>
  dayFormat.format(new Date(`${day}T00:00:00Z`));
