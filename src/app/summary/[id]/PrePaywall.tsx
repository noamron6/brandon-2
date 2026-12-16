"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import type { ChatMetrics, LockedPreviewData, ParticipantStat, RedactedText } from "@/lib/types";
import { Reveal, useInView } from "./ReportSections";

/** Number of tap-to-continue chapters a free reader goes through. */
export const TOTAL_CHAPTERS = 4;

// ─────────────────────────────────────────────
// Chapter pacing
// ─────────────────────────────────────────────

export function ChapterHeader({ chapter, title, sub }: { chapter: number; title: string; sub: string }) {
  return (
    <header className="flex flex-col gap-2 border-t border-slate-200 pt-6">
      <div className="flex items-center gap-1.5" aria-label={`פרק ${chapter} מתוך ${TOTAL_CHAPTERS}`}>
        {Array.from({ length: TOTAL_CHAPTERS }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < chapter ? "bg-sky-600" : "bg-slate-200"}`} />
        ))}
      </div>
      <span className="text-[11px] font-bold text-slate-400">
        פרק {chapter} מתוך {TOTAL_CHAPTERS}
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

function cliffhangerLines(totalMessages: number | undefined, m: ChatMetrics | null | undefined): string[] {
  const lines: string[] = [];
  lines.push("רגע. לפני שממשיכים, תנשמו.");
  if (totalMessages) {
    lines.push(`קראתי ${totalMessages.toLocaleString("he-IL")} הודעות. את כולן. אף אחד לא ביקש ממני סליחה.`);
  }
  const late = m?.activityRhythm;
  if (late && late.lateNightPercentage > 0) {
    lines.push(
      `${late.lateNightPercentage}% מההודעות נשלחו אחרי ${late.lateNightStartHour}:00. ומה שנכתב בלילה, נשאר בתיק.`
    );
  }
  const top = [...(m?.nicknames || [])].filter((n) => n.nickname).sort((a, b) => b.count - a.count)[0];
  if (top) {
    lines.push(`״${top.nickname}״ נאמר שם ${top.count} פעמים (${top.name}, אנחנו רואים אותך). זה לא מה שיציל אתכם.`);
  }
  lines.push("כל מה שקראתם עד עכשיו? זה היה החימום.");
  return lines;
}

const LINE_DELAY_MS = 1400;

export function Cliffhanger({ totalMessages, metrics }: { totalMessages?: number; metrics?: ChatMetrics | null }) {
  const { ref, seen } = useInView<HTMLDivElement>();
  const lines = cliffhangerLines(totalMessages, metrics);
  const [shown, setShown] = useState(0);
  const done = shown >= lines.length;

  useEffect(() => {
    if (!seen || done) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setShown((n) => (reduced ? lines.length : n + 1)), reduced ? 0 : LINE_DELAY_MS);
    return () => clearTimeout(t);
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
        <div className="flex items-center gap-1.5 text-xs text-slate-400" aria-label="JHON מקליד">
          <span>JHON מקליד</span>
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
// Locked dossier: opening words + redaction bars
// ─────────────────────────────────────────────

/** The bars are sized by word length only; the hidden words never reach the browser. */
function Redacted({ value, dark = false }: { value: RedactedText; dark?: boolean }) {
  return (
    <span>
      {value.visible && <span>{value.visible} </span>}
      {value.hidden.map((len, i) => (
        <React.Fragment key={i}>
          <span
            aria-hidden="true"
            className={`inline-block h-[0.85em] align-middle rounded blur-[2px] ${dark ? "bg-white/40" : "bg-slate-400/70"}`}
            style={{ width: `${len * 0.55}em` }}
          />{" "}
        </React.Fragment>
      ))}
      {value.hidden.length > 0 && <span className="sr-only">(ההמשך נעול)</span>}
    </span>
  );
}

function LockedCard({
  emoji,
  title,
  teaser,
  delay = 0,
  dark = false,
  children,
}: {
  emoji: string;
  title: string;
  teaser?: string;
  delay?: number;
  dark?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Reveal delay={delay}>
      <section
        className={`rounded-3xl border p-5 flex flex-col gap-3 shadow-sm select-none ${
          dark ? "bg-slate-900 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-800"
        }`}
      >
        <header className="flex items-center justify-between gap-2">
          <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
            <span aria-hidden="true">{emoji}</span>
            <span>{title}</span>
          </h3>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-300 text-amber-950 shrink-0">
            🔒 נעול
          </span>
        </header>
        {teaser && <p className={`text-sm font-bold ${dark ? "text-amber-300" : "text-rose-700"}`}>{teaser}</p>}
        {children}
      </section>
    </Reveal>
  );
}

const countFor = (participants: ParticipantStat[], name: string) => participants.find((p) => p.name === name)?.count;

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
  return (
    <Reveal>
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2 border-b border-sky-100 pb-2">
          <span className="text-2xl">🎭</span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">מסדר זיהוי: הפרופיל של {profile.user_name}</h2>
        </div>
        <div className="relative rounded-3xl border-2 border-sky-300 bg-gradient-to-br from-sky-50 to-indigo-50 overflow-hidden select-none">
          <div className="p-5 sm:p-6 flex flex-col gap-3 text-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-lg">{profile.user_name}</h3>
              {messageCount !== undefined && (
                <span className="px-3 py-1 rounded-full bg-slate-900 text-amber-300 font-bold text-xs">
                  {messageCount.toLocaleString("he-IL")} הודעות בתיק
                </span>
              )}
            </div>
            <p className="text-sm font-bold">
              התואר: <Redacted value={profile.roast_title} />
            </p>
            <p className="text-sm sm:text-base leading-loose">
              <Redacted value={profile.analysis} />
            </p>
          </div>
          <div className="bg-gradient-to-t from-white via-white to-white/70 px-5 pb-6 pt-8 -mt-10 relative flex flex-col items-center gap-3 text-center">
            <span className="text-3xl" aria-hidden="true">🔒</span>
            <p className="text-base sm:text-lg font-black text-slate-900 max-w-md">
              {teaser || `מה שמצאנו על ${profile.user_name} לא יוצא מכאן בחינם.`}
            </p>
            <UnlockButton onUnlock={onUnlock} busy={busy} label={`תחשפו את ${profile.user_name} ואת כל השאר • 20 ₪`} />
            {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
          </div>
        </div>
      </section>
    </Reveal>
  );
}

function UnlockButton({ onUnlock, busy, label }: { onUnlock: () => void; busy: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={onUnlock}
      disabled={busy}
      className="animate-nudge w-full sm:w-auto px-8 py-4 rounded-2xl font-black text-white text-base sm:text-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-wait"
    >
      {busy ? (
        <span className="w-6 h-6 rounded-full border-2 border-white border-t-transparent animate-spin" aria-label="טוען" />
      ) : (
        <span>{label} ⚡</span>
      )}
    </button>
  );
}

function LockedText({ emoji, title, value, dark }: { emoji: string; title: string; value: RedactedText | null; dark?: boolean }) {
  if (!value) return null;
  return (
    <LockedCard emoji={emoji} title={title} delay={100} dark={dark}>
      <p className={`text-sm leading-loose ${dark ? "text-slate-200" : ""}`}>
        <Redacted value={value} dark={dark} />
      </p>
    </LockedCard>
  );
}

export function LockedDossier({
  preview,
  teasers,
  participants,
}: {
  preview: LockedPreviewData;
  teasers: string[];
  participants: ParticipantStat[];
}) {
  const quotes = preview.red_flags.flatMap((f) => (f.evidence ? [f.evidence] : []));

  return (
    <div className="flex flex-col gap-4">
      {preview.additional_profiles.map((p) => (
        <LockedCard
          key={p.user_name}
          emoji="🎭"
          title={`מסדר זיהוי: ${p.user_name}`}
          teaser={countFor(participants, p.user_name) ? `${countFor(participants, p.user_name)} הודעות נבדקו` : undefined}
          delay={100}
        >
          <p className="text-sm leading-loose">
            <Redacted value={p.analysis} />
          </p>
        </LockedCard>
      ))}

      <LockedText emoji="🧠" title="ניתוח העומק של הדינמיקה" value={preview.relationship_deep_dive} />

      {quotes.length > 0 && (
        <LockedCard emoji="📱" title={`${quotes.length} הודעות שמסגירות אתכם`} delay={100} dark>
          <p className="text-sm text-slate-300">ציטוטים אמיתיים מהצ'אט. ההתחלה תיראה לכם מוכרת.</p>
          <div className="flex flex-col gap-2 rounded-2xl bg-[#0b141a] p-3">
            {quotes.map((q, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-slate-900 ${
                  i % 2 === 0 ? "self-start bg-[#dcf8c6] rounded-tr-sm" : "self-end bg-white rounded-tl-sm"
                }`}
              >
                <span className="block font-bold text-xs text-sky-800">{q.sender}</span>
                <span className="text-sm leading-loose">
                  <Redacted value={q.quote} />
                </span>
              </div>
            ))}
          </div>
        </LockedCard>
      )}

      {preview.red_flags.length > 0 && (
        <LockedCard emoji="🚩" title={`${preview.red_flags.length} דגלים אדומים`} teaser={teasers[1]} delay={100}>
          <ol className="flex flex-col gap-2">
            {preview.red_flags.map((f, i) => (
              <li key={i} className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm font-bold">
                #{i + 1} <Redacted value={f.trait_name} />
              </li>
            ))}
          </ol>
          {preview.red_flags_verdict && (
            <p className="text-sm leading-loose">
              <span className="font-black">פסק הדין: </span>
              <Redacted value={preview.red_flags_verdict} />
            </p>
          )}
        </LockedCard>
      )}

      {preview.receipts.length > 0 && (
        <LockedCard emoji="🧾" title={`הקבלות: ${preview.receipts.length} רגעי פדיחה`} delay={100}>
          <ul className="flex flex-col gap-2">
            {preview.receipts.map((r, i) => (
              <li key={i} className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm leading-loose">
                <span className="font-bold text-sky-800">{r.sender}: </span>
                <Redacted value={r.quote} />
              </li>
            ))}
          </ul>
        </LockedCard>
      )}

      {preview.toxicity_labels.length > 0 && (
        <LockedCard emoji="☣️" title="מד הרעילות" delay={100} dark>
          {preview.toxicity_labels.map((label) => (
            <div key={label} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm font-bold">
                <span>{label}</span>
                <span className="font-mono text-amber-300">??%</span>
              </div>
              <div className="h-3 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full w-full animate-pulse bg-gradient-to-l from-rose-500/70 to-amber-400/40" />
              </div>
            </div>
          ))}
        </LockedCard>
      )}

      {preview.awards.length > 0 && (
        <LockedCard emoji="🏆" title="פרסי הצ'אט" delay={100}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {preview.awards.map((a, i) => (
              <div key={i} className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center text-sm font-bold">
                <Redacted value={a.award_title} />
                <span className="block mt-2 text-xs text-slate-500">הזוכה: ███ (כן, זה אחד מכם)</span>
              </div>
            ))}
          </div>
        </LockedCard>
      )}

      <LockedCard emoji="🐘" title="הפיל שבחדר" delay={100}>
        <p className="text-sm leading-loose">
          <Redacted value={preview.unspoken_truth} />
        </p>
      </LockedCard>

      <LockedText emoji="🎤" title="מופע הסטנדאפ המלא" value={preview.standup_roast} dark />

      <LockedCard emoji="🔮" title="גזר הדין: אתם בעוד 5 שנים" teaser={teasers[2]} delay={100} dark>
        <p className="text-sm leading-loose text-slate-200">
          <Redacted value={preview.final_verdict} dark />
        </p>
      </LockedCard>
    </div>
  );
}

// ─────────────────────────────────────────────
// The climax: unlock CTA
// ─────────────────────────────────────────────

export function UnlockCta({
  onUnlock,
  busy,
  error,
  otherName,
}: {
  onUnlock: () => void;
  busy: boolean;
  error: string | null;
  otherName?: string;
}) {
  return (
    <Reveal>
      <div className="rounded-3xl border-2 border-emerald-500 bg-gradient-to-b from-emerald-50 to-white p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-lg">
        <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-sky-600 shadow-md bg-white">
          <Image src="/jhon.jpg" alt="JHON Detective" fill className="object-cover" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900">התיק סגור. רק נשאר לפתוח.</h2>
        <p className="text-slate-600 text-sm sm:text-base max-w-md leading-relaxed">
          {otherName ? `${otherName} עוד לא יודע/ת מה כתוב שם. ` : ""}
          אפשר להמשיך לחיות בהכחשה, ואפשר לגלות.
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">{error}</div>
        )}

        <UnlockButton onUnlock={onUnlock} busy={busy} label="תפתחו את התיק • 20 ₪" />

        <div className="flex flex-wrap justify-center items-center gap-x-3 text-xs text-slate-500 font-medium">
          <span>תשלום חד-פעמי ומאובטח</span>
          <span>•</span>
          <span>קישור אישי לשיתוף</span>
        </div>
      </div>
    </Reveal>
  );
}
