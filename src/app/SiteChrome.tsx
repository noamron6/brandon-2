"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { findPreset, PRESET_LANGUAGES } from "@/lib/languages";
import { errorText, ErrorInfo } from "@/lib/appStrings";
import { toErrorInfo } from "@/lib/errors";
import { useAppI18n } from "./AppI18n";

function LanguagePill() {
  const { t, language, chooseLanguage } = useAppI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  const change = async (next: string) => {
    setBusy(true);
    setError(null);
    try {
      await chooseLanguage(next);
    } catch (err) {
      setError(toErrorInfo(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <label className="flex items-center gap-1 rounded-full border border-slate-200 bg-white ps-2.5 pe-1 py-1 text-xs font-bold text-slate-700">
        {busy ? (
          <span className="w-3.5 h-3.5 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
        ) : (
          <span aria-hidden="true">🌐</span>
        )}
        <select
          aria-label={t.header.language}
          value={language}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
          className="bg-transparent max-w-28 cursor-pointer disabled:cursor-wait focus:outline-sky-500"
        >
          {PRESET_LANGUAGES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.native}
            </option>
          ))}
          {!findPreset(language) && <option value={language}>{language}</option>}
        </select>
      </label>
      {error && (
        <p role="alert" className="absolute top-full end-0 mt-1 w-56 rounded-xl border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 shadow-md">
          {errorText(language, error)}
        </p>
      )}
    </div>
  );
}

export function SiteHeader() {
  const { t } = useAppI18n();

  return (
    <header className="relative z-20 border-b border-slate-200/80 bg-white/80 backdrop-blur-md sticky top-0 shadow-xs">
      <div className="max-w-5xl mx-auto px-4 h-18 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 sm:gap-3 min-w-0 group transition-transform active:scale-95">
          {/* Circular Avatar in Header */}
          <div className="relative shrink-0 w-11 h-11 rounded-full overflow-hidden border-2 border-sky-600 shadow-sm group-hover:rotate-6 transition-transform bg-white">
            <Image src="/john.jpg" alt="JOHN Detective" fill className="object-cover" priority />
          </div>

          <div className="flex flex-col min-w-0">
            <span className="font-extrabold text-sm sm:text-xl tracking-tight text-slate-900 group-hover:text-sky-600 transition-colors truncate">
              {t.header.brand} 🔍
            </span>
            <span className="text-xs text-slate-500 font-medium hidden md:inline truncate">{t.header.tagline}</span>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-3 sm:gap-4 text-sm">
          <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {t.header.free}
          </span>
          <LanguagePill />
          <Link href="/privacy" className="hidden sm:inline text-slate-600 hover:text-sky-600 font-medium transition-colors">
            {t.header.privacy}
          </Link>
          <Link href="/terms" className="hidden sm:inline text-slate-600 hover:text-sky-600 font-medium transition-colors">
            {t.header.terms}
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t } = useAppI18n();

  return (
    <footer className="relative z-10 border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500 mt-12">
      <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-base">☕️</span>
          <p>{t.footer.credit}</p>
        </div>
        <div className="flex flex-wrap justify-center items-center gap-4 font-medium">
          <span>🔒 {t.footer.private}</span>
          <span>•</span>
          <Link href="/privacy" className="hover:text-sky-600 hover:underline">
            {t.footer.privacy}
          </Link>
          <span>•</span>
          <Link href="/terms" className="hover:text-sky-600 hover:underline">
            {t.footer.terms}
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function ReportLoading() {
  const { t } = useAppI18n();

  return (
    <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-4 text-center">
      <div className="w-12 h-12 rounded-full border-4 border-sky-600 border-t-transparent animate-spin" />
      <p className="text-slate-600 font-medium">{t.report.loading}</p>
    </div>
  );
}
