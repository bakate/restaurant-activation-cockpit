import type { Format } from "../format";
import { createEnglish } from "./en";
import { createFrench, type Messages } from "./fr";
import type { Locale } from "./locales";

export const catalogs = {
  fr: createFrench,
  en: createEnglish,
} as const satisfies Record<Locale, (format: Format) => Messages>;
