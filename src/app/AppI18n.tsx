"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppStrings, getAppStrings, LANGUAGE_COOKIE, siteDirection, uiLanguage } from "@/lib/appStrings";
import { findPreset } from "@/lib/languages";

type Switcher = (language: string) => Promise<void>;

interface AppI18nValue {
  /** A preset code, or the language name the visitor typed. Also the report language. */
  language: string;
  t: AppStrings;
  dir: "rtl" | "ltr";
  /** BCP-47 tag of the dictionary in use. */
  locale: string;
  /** Changes the site language. persist=false shows it without saving the preference. */
  setLanguage: (language: string, options?: { persist?: boolean }) => void;
  /** Header switcher: a report on screen is translated first, otherwise only the site changes. */
  chooseLanguage: Switcher;
  /** A report page registers how to translate itself; returns the unregister function. */
  registerReportSwitcher: (switcher: Switcher) => () => void;
}

const AppI18nContext = createContext<AppI18nValue | null>(null);

export function useAppI18n(): AppI18nValue {
  const value = useContext(AppI18nContext);
  if (!value) throw new Error("useAppI18n must be used inside AppI18nProvider");
  return value;
}

export function AppI18nProvider({ initialLanguage, children }: { initialLanguage: string; children: React.ReactNode }) {
  const [language, setState] = useState(initialLanguage);
  const reportSwitcher = useRef<Switcher | null>(null);

  const setLanguage = useCallback((next: string, { persist = true } = {}) => {
    setState(next);
    if (persist) {
      document.cookie = `${LANGUAGE_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=31536000; samesite=lax`;
    }
  }, []);

  const chooseLanguage = useCallback<Switcher>(
    async (next) => {
      if (reportSwitcher.current) await reportSwitcher.current(next);
      else setLanguage(next);
    },
    [setLanguage]
  );

  const registerReportSwitcher = useCallback((switcher: Switcher) => {
    reportSwitcher.current = switcher;
    return () => {
      reportSwitcher.current = null;
    };
  }, []);

  const dir = siteDirection(language);
  const locale = findPreset(uiLanguage(language))!.locale;

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = uiLanguage(language);
    document.title = getAppStrings(language).meta.title;
  }, [dir, language]);

  const value = useMemo(
    () => ({ language, t: getAppStrings(language), dir, locale, setLanguage, chooseLanguage, registerReportSwitcher }),
    [language, dir, locale, setLanguage, chooseLanguage, registerReportSwitcher]
  );

  return <AppI18nContext.Provider value={value}>{children}</AppI18nContext.Provider>;
}
