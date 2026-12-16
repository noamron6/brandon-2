"use client";

import { createContext, useContext } from "react";
import { getUiStrings, UiStrings } from "@/lib/reportStrings";

export interface ReportI18nValue {
  t: UiStrings;
  /** BCP-47 tag for number and date formatting. */
  locale: string;
  dir: "rtl" | "ltr";
}

const ReportI18nContext = createContext<ReportI18nValue>({ t: getUiStrings("he"), locale: "he-IL", dir: "rtl" });

export const ReportI18nProvider = ReportI18nContext.Provider;
export const useReportI18n = () => useContext(ReportI18nContext);
