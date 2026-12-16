"use client";

import React, { useState } from "react";
import { languageLabel, MAX_CUSTOM_LANGUAGE_LENGTH, PRESET_LANGUAGES, findPreset } from "@/lib/languages";
import { useReportI18n } from "./ReportI18n";

const OTHER = "__other__";

export default function LanguageSwitcher({
  language,
  onSwitch,
}: {
  language: string;
  /** Resolves once the report is shown in the new language; throws with a readable message. */
  onSwitch: (language: string) => Promise<void>;
}) {
  const { t } = useReportI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOther, setShowOther] = useState(false);
  const [custom, setCustom] = useState("");

  const change = async (next: string) => {
    if (!next.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSwitch(next.trim());
      setShowOther(false);
      setCustom("");
    } catch (err: any) {
      setError(err.message || t.translateError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="print:hidden flex flex-col items-end gap-2">
      <label className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white ps-3 pe-1.5 py-1 text-xs font-bold text-slate-700">
        <span aria-hidden="true">🌐</span>
        <select
          aria-label={t.languageSwitch}
          value={showOther ? OTHER : language}
          disabled={busy}
          onChange={(e) => {
            const next = e.target.value;
            setError(null);
            setShowOther(next === OTHER);
            if (next !== OTHER) change(next);
          }}
          className="bg-transparent py-0.5 cursor-pointer disabled:cursor-wait focus:outline-sky-500"
        >
          {PRESET_LANGUAGES.map((p) => (
            <option key={p.code} value={p.code}>
              {p.flag} {p.native}
            </option>
          ))}
          {!findPreset(language) && <option value={language}>🌍 {languageLabel(language)}</option>}
          <option value={OTHER}>🌍 {t.otherLanguage}…</option>
        </select>
      </label>

      {showOther && !busy && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            change(custom);
          }}
          className="flex items-center gap-2"
        >
          <input
            autoFocus
            value={custom}
            maxLength={MAX_CUSTOM_LANGUAGE_LENGTH}
            onChange={(e) => setCustom(e.target.value)}
            aria-label={t.otherLanguage}
            placeholder={t.otherLanguagePlaceholder}
            className="w-44 text-base bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-sky-500 placeholder:text-xs"
          />
          <button type="submit" className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">
            {t.translate}
          </button>
        </form>
      )}

      {busy && (
        <p role="status" className="flex items-center gap-2 text-xs font-bold text-sky-700">
          <span className="w-3.5 h-3.5 shrink-0 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
          {t.translating}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
