import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { createFormat, type Format } from "#src/shared/format";
import { catalogs } from "./catalogs";
import type { Messages } from "./fr";
import { defaultLocale, isLocale, type Locale } from "./locales";

type I18n = {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
  readonly t: Messages;
  readonly format: Format;
};

const I18nContext = createContext<I18n | undefined>(undefined);

const storageKey = "cockpit.locale";

// The chosen locale survives a reload. Storage can be missing or blocked: French then.
const readStoredLocale = (): Locale => {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored !== null && isLocale(stored) ? stored : defaultLocale;
  } catch {
    return defaultLocale;
  }
};

const storeLocale = (locale: Locale): void => {
  try {
    localStorage.setItem(storageKey, locale);
  } catch {
    // The choice then lasts for the visit only.
  }
};

export const I18nProvider = ({
  children,
}: {
  readonly children: ReactNode;
}) => {
  const [locale, setLocaleState] = useState(readStoredLocale);

  // Screen readers and the browser's spelling and hyphenation follow the page's language.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const i18n = useMemo((): I18n => {
    const format = createFormat(locale);

    return {
      locale,
      setLocale: (next) => {
        storeLocale(next);
        setLocaleState(next);
      },
      t: catalogs[locale](format),
      format,
    };
  }, [locale]);

  return <I18nContext value={i18n}>{children}</I18nContext>;
};

export const useI18n = (): I18n => {
  const i18n = useContext(I18nContext);

  if (i18n === undefined) {
    throw new Error("useI18n is used outside of I18nProvider.");
  }
  return i18n;
};
