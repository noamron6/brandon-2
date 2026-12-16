"use client";

import React from "react";
import { MAX_CUSTOM_LANGUAGE_LENGTH, PRESET_LANGUAGES } from "@/lib/languages";
import { useAppI18n } from "./AppI18n";

export const OTHER_LANGUAGE = "other";

interface LanguageStepProps {
  /** A preset code, or OTHER_LANGUAGE. */
  choice: string;
  custom: string;
  error: string | null;
  onChoice: (choice: string) => void;
  onCustom: (value: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

const pill = (selected: boolean) =>
  `min-h-14 px-4 rounded-full border-2 flex items-center justify-center gap-2.5 font-bold text-base transition-all cursor-pointer active:scale-[0.98] ${
    selected
      ? "border-sky-600 bg-sky-50 text-sky-900 ring-2 ring-sky-500/20"
      : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
  }`;

export default function LanguageStep({
  choice,
  custom,
  error,
  onChoice,
  onCustom,
  onBack,
  onContinue,
}: LanguageStepProps) {
  const isOther = choice === OTHER_LANGUAGE;
  const { t, dir } = useAppI18n();
  const s = t.languageStep;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onContinue();
      }}
      className="friendly-card p-5 sm:p-8 flex flex-col gap-5 shadow-md border-slate-200 animate-fadeIn max-w-xl mx-auto w-full"
    >
      <div className="text-center">
        <h2 id="language-title" className="text-2xl font-black text-slate-900">
          {s.title}
        </h2>
        <p className="text-sm text-slate-500 mt-1">{s.subtitle}</p>
      </div>

      <div role="radiogroup" aria-labelledby="language-title" className="grid grid-cols-2 gap-3">
        {PRESET_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            role="radio"
            aria-checked={choice === lang.code}
            onClick={() => onChoice(lang.code)}
            className={pill(choice === lang.code)}
          >
            <span className="text-2xl leading-none" aria-hidden="true">
              {lang.flag}
            </span>
            <span dir="auto" lang={lang.code}>{lang.native}</span>
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={isOther}
          onClick={() => onChoice(OTHER_LANGUAGE)}
          className={`col-span-2 ${pill(isOther)}`}
        >
          <span className="text-2xl leading-none" aria-hidden="true">
            🌍
          </span>
          <span>{s.other}</span>
        </button>
      </div>

      {isOther && (
        <input
          type="text"
          autoFocus
          value={custom}
          maxLength={MAX_CUSTOM_LANGUAGE_LENGTH}
          onChange={(e) => onCustom(e.target.value)}
          aria-label={s.otherLabel}
          placeholder={s.otherPlaceholder}
          className="animate-fadeIn w-full text-base bg-slate-50 border-2 border-slate-200 rounded-2xl px-4 py-3 focus:outline-none focus:border-sky-500 placeholder:text-xs"
        />
      )}

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          ⚠️ {error}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-3.5 rounded-2xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer text-sm"
        >
          {dir === "rtl" ? "→" : "←"} {s.back}
        </button>
        <button
          type="submit"
          className="flex-1 py-3.5 rounded-2xl font-bold text-white bg-sky-600 hover:bg-sky-500 active:scale-[0.99] transition-all shadow-md shadow-sky-500/20 cursor-pointer"
        >
          {s.next} {dir === "rtl" ? "←" : "→"}
        </button>
      </div>
    </form>
  );
}
