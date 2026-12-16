"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import type { ChatMetrics, LockedPreviewData, RedactedText } from "@/lib/types";
import { Reveal, useInView } from "./ReportSections";
import { fillString, UiStrings } from "@/lib/reportStrings";
import { useReportI18n } from "./ReportI18n";

/** Number of tap-to-continue chapters a free reader goes through. */
export const TOTAL_CHAPTERS = 4;

// ─────────────────────────────────────────────
// Chapter pacing
// ─────────────────────────────────────────────

export function ChapterHeader({ chapter, title, sub }: { chapter: number; title: string; sub: string }) {
  const { t } = useReportI18n();
  const position = fillString(t.chapterOf, { n: chapter, total: TOTAL_CHAPTERS });
  return (
    <header className="flex flex-col gap-2 border-t border-slate-200 pt-6">
      <div className="flex items-center gap-1.5" aria-label={position}>
        {Array.from({ length: TOTAL_CHAPTERS }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < chapter ? "bg-sky-600" : "bg-slate-200"}`} />
        ))}
      </div>
      <span className="text-[11px] font-bold text-slate-400">
        {position}
      </span>
      <h2 className="text-xl sm:text-2xl font-black text-slate-900">{title}</h2>
      <p className="text-sm text-slate-500">{sub}</p>
    </header>
  );
}

export function NextChapterButton({ hook, label, onClick }: { hook: string; label: string; onClick: () => void }) {
  return (
    <Reveal className="flex flex-col items-center gap-3 text-center py-2">
      <p className="text-sm sm:text-base font-bold text-slate-700 max-w-md">{hook}</p>
      <button
        type="button"
        onClick={onClick}
        className="animate-nudge px-7 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm sm:text-base shadow-md active:scale-[0.98] transition-transform cursor-pointer"
      >
        {label} ↓
      </button>
    </Reveal>
  );
}

// ─────────────────────────────────────────────
// Cliffhanger: lines "typed" one after the other, built from the real metrics
// ─────────────────────────────────────────────

function cliffhangerLines(
  t: UiStrings,
  locale: string,
  totalMessages: number | undefined,
  m: ChatMetrics | null | undefined
): string[] {
  const lines: string[] = [];
  lines.push(t.cliffBreathe);
  if (totalMessages) {
    lines.push(fillString(t.cliffRead, { count: totalMessages.toLocaleString(locale) }));
  }
  const late = m?.activityRhythm;
  if (late && late.lateNightPercentage > 0) {
    lines.push(fillString(t.cliffNight, { percent: late.lateNightPercentage, hour: late.lateNightStartHour }));
  }
  const top = [...(m?.nicknames || [])].filter((n) => n.nickname).sort((a, b) => b.count - a.count)[0];
  if (top) {
    lines.push(fillString(t.cliffNickname, { nickname: top.nickname!, count: top.count, name: top.name }));
  }
  lines.push(t.cliffWarmup);
  return lines;
}

const LINE_DELAY_MS = 1400;

export function Cliffhanger({ totalMessages, metrics }: { totalMessages?: number; metrics?: ChatMetrics | null }) {
  const { ref, seen } = useInView<HTMLDivElement>();
  const { t, locale } = useReportI18n();
  const lines = cliffhangerLines(t, locale, totalMessages, metrics);
  const [shown, setShown] = useState(0);
  const done = shown >= lines.length;

  useEffect(() => {
    if (!seen || done) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setShown((n) => (reduced ? lines.length : n + 1)), reduced ? 0 : LINE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [seen, shown, done, lines.length]);

  return (
    <div ref={ref} className="rounded-3xl bg-slate-950 text-white p-5 sm:p-7 flex flex-col gap-3 min-h-72 shadow-xl">
      {lines.slice(0, shown).map((line, i) => (
        <p
          key={i}
          className={`animate-rise leading-relaxed ${
            i === lines.length - 1
              ? "text-lg sm:text-2xl font-black text-amber-300 pt-2"
              : "text-sm sm:text-base text-slate-200"
          }`}
        >
          {line}
        </p>
      ))}
      {!done && (
        <div className="flex items-center gap-1.5 text-xs text-slate-400" aria-label={t.typing}>
          <span>{t.typing}</span>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// The hard paywall: opening words + redaction bars
// ─────────────────────────────────────────────

/** The bars are sized by word length only; the hidden words never reach the browser. */
function Redacted({ value }: { value: RedactedText }) {
  const { t } = useReportI18n();
  return (
    <span>
      {value.visible && <span>{value.visible} </span>}
      {value.hidden.map((len, i) => (
        <React.Fragment key={i}>
          <span
            aria-hidden="true"
            className="inline-block h-[0.85em] align-middle rounded blur-[2px] bg-slate-400/70"
            style={{ width: `${len * 0.55}em` }}
          />{" "}
        </React.Fragment>
      ))}
      {value.hidden.length > 0 && <span className="sr-only">{t.hiddenContinues}</span>}
    </span>
  );
}

/** Compact checklist of what the payment opens. */
function UnlockChecklist() {
  const { t } = useReportI18n();
  const items = [
    t.includesProfiles,
    t.deepDive,
    t.includesRedFlags,
    t.includesReceipts,
    t.toxicityTitle,
    t.awardsTitle,
    t.standupTitle,
    t.includesVerdict,
  ];
  return (
    <div className="w-full max-w-md flex flex-col gap-2 text-start">
      <p className="text-xs font-bold text-slate-500">{t.includesTitle}</p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-xs sm:text-sm font-bold text-slate-800">
            <span className="text-emerald-600" aria-hidden="true">✓</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The paywall line: the second participant's lineup, visibly there and locked. */
export function SecondProfileLock({
  profile,
  messageCount,
  teaser,
  onUnlock,
  busy,
  error,
}: {
  profile: LockedPreviewData["profile"];
  messageCount?: number;
  teaser?: string;
  onUnlock: () => void;
  busy: boolean;
  error: string | null;
}) {
  const { t, locale } = useReportI18n();
  return (
    <Reveal>
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2 border-b border-sky-100 pb-2">
          <span className="text-2xl">🎭</span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">{fillString(t.lineupOf, { name: profile.user_name })}</h2>
        </div>
        <div className="relative rounded-3xl border-2 border-sky-300 bg-gradient-to-br from-sky-50 to-indigo-50 overflow-hidden select-none">
          <div className="p-5 sm:p-6 flex flex-col gap-3 text-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-lg">{profile.user_name}</h3>
              {messageCount !== undefined && (
                <span className="px-3 py-1 rounded-full bg-slate-900 text-amber-300 font-bold text-xs">
                  {fillString(t.inFile, { count: messageCount.toLocaleString(locale) })}
                </span>
              )}
            </div>
            <p className="text-sm font-bold">
              {t.titleLabel} <Redacted value={profile.roast_title} />
            </p>
            <p className="text-sm sm:text-base leading-loose">
              <Redacted value={profile.analysis} />
            </p>
          </div>
          <div className="bg-gradient-to-t from-white via-white to-white/70 px-5 pb-6 pt-8 -mt-10 relative flex flex-col items-center gap-3 text-center">
            <span className="text-3xl" aria-hidden="true">🔒</span>
            <p className="text-base sm:text-lg font-black text-slate-900 max-w-md">
              {teaser || fillString(t.lockedProfileFallback, { name: profile.user_name })}
            </p>
            <UnlockChecklist />
            <UnlockButton onUnlock={onUnlock} busy={busy} label={fillString(t.unlockProfile, { name: profile.user_name })} />
            {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
          </div>
        </div>
      </section>
    </Reveal>
  );
}

function UnlockButton({ onUnlock, busy, label }: { onUnlock: () => void; busy: boolean; label: string }) {
  const { t } = useReportI18n();
  return (
    <button
      type="button"
      onClick={onUnlock}
      disabled={busy}
      className="animate-nudge w-full sm:w-auto px-8 py-4 rounded-2xl font-black text-white text-base sm:text-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-wait"
    >
      {busy ? (
        <span className="w-6 h-6 rounded-full border-2 border-white border-t-transparent animate-spin" aria-label={t.loading} />
      ) : (
        <span>{label} ⚡</span>
      )}
    </button>
  );
}

// ─────────────────────────────────────────────
// Fallback CTA for reports with no second profile to preview
// ─────────────────────────────────────────────

export function UnlockCta({
  onUnlock,
  busy,
  error,
}: {
  onUnlock: () => void;
  busy: boolean;
  error: string | null;
}) {
  const { t } = useReportI18n();
  return (
    <Reveal>
      <div className="rounded-3xl border-2 border-emerald-500 bg-gradient-to-b from-emerald-50 to-white p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-lg">
        <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-sky-600 shadow-md bg-white">
          <Image src="/john.jpg" alt="JOHN Detective" fill className="object-cover" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900">{t.caseClosed}</h2>
        <p className="text-slate-600 text-sm sm:text-base max-w-md leading-relaxed">
          {t.denial}
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">{error}</div>
        )}

        <UnlockChecklist />

        <UnlockButton onUnlock={onUnlock} busy={busy} label={t.unlockCta} />

        <div className="flex flex-wrap justify-center items-center gap-x-3 text-xs text-slate-500 font-medium">
          <span>{t.securePayment}</span>
          <span>•</span>
          <span>{t.personalLink}</span>
        </div>
      </div>
    </Reveal>
  );
}
