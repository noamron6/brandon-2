"use client";

import React, { useEffect, useRef, useState } from "react";
import type {
  BookendMessage,
  ChatAward,
  ChatMetrics,
  EvidenceQuote,
  StatsRoasts,
  ToxicityMetric,
} from "@/lib/types";
import { fillString } from "@/lib/reportStrings";
import { useReportI18n } from "./ReportI18n";

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

/** True once the element has scrolled into view (stays true afterwards). */
export function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen };
}

/** Fade + rise on first scroll into view: the "story" flow. */
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  /** Milliseconds to wait after scrolling into view, for staggering. */
  delay?: number;
}) {
  const { ref, seen } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none ${
        seen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
      } ${className}`}
    >
      {children}
    </div>
  );
}

function fmtDate(date: string | null | undefined, locale: string): string {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(locale, { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
}

function fmtHour(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

const PERSON_COLORS = [
  { bar: "bg-sky-400", text: "text-sky-300" },
  { bar: "bg-pink-400", text: "text-pink-300" },
  { bar: "bg-amber-400", text: "text-amber-300" },
  { bar: "bg-emerald-400", text: "text-emerald-300" },
  { bar: "bg-violet-400", text: "text-violet-300" },
];
const personColor = (i: number) => PERSON_COLORS[i % PERSON_COLORS.length];

// ─────────────────────────────────────────────
// WhatsApp bubble
// ─────────────────────────────────────────────

export function ChatBubble({
  sender,
  text,
  meta,
  mine = false,
  clamp = false,
}: {
  sender: string;
  text: string;
  meta?: string;
  /** Green bubble on the start side; otherwise white bubble on the opposite side. */
  mine?: boolean;
  clamp?: boolean;
}) {
  return (
    <div
      className={`max-w-[92%] sm:max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm text-slate-900 ${
        mine ? "self-start bg-[#dcf8c6] rounded-ss-sm" : "self-end bg-white rounded-se-sm"
      }`}
    >
      <div className="flex items-center justify-between gap-4 mb-0.5">
        <span className={`font-bold text-xs ${mine ? "text-[#075e54]" : "text-sky-700"}`}>{sender}</span>
        {meta && <span className="text-[10px] text-slate-500 font-mono shrink-0">{meta}</span>}
      </div>
      <p dir="auto" className={`text-sm leading-snug whitespace-pre-line break-words ${clamp ? "line-clamp-[12]" : ""}`}>{text}</p>
    </div>
  );
}

/** Wallpaper-like container for a stack of bubbles. */
function ChatPane({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2 rounded-2xl bg-[#0b141a] p-3 sm:p-4 border border-white/10">{children}</div>;
}

// ─────────────────────────────────────────────
// Stat card shell: colourful card + AI one-liner right underneath
// ─────────────────────────────────────────────

type Theme = "sky" | "pink" | "amber" | "emerald" | "violet";

const THEMES: Record<Theme, { card: string; chip: string; roast: string }> = {
  sky: {
    card: "bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 border-sky-500/30",
    chip: "bg-sky-300 text-sky-950",
    roast: "bg-sky-100 border-sky-300 text-sky-950",
  },
  pink: {
    card: "bg-gradient-to-br from-slate-900 via-fuchsia-950 to-slate-900 border-pink-500/30",
    chip: "bg-pink-300 text-pink-950",
    roast: "bg-pink-100 border-pink-300 text-pink-950",
  },
  amber: {
    card: "bg-gradient-to-br from-slate-900 via-amber-950 to-slate-900 border-amber-500/30",
    chip: "bg-amber-300 text-amber-950",
    roast: "bg-amber-100 border-amber-300 text-amber-950",
  },
  emerald: {
    card: "bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 border-emerald-500/30",
    chip: "bg-emerald-300 text-emerald-950",
    roast: "bg-emerald-100 border-emerald-300 text-emerald-950",
  },
  violet: {
    card: "bg-gradient-to-br from-slate-900 via-violet-950 to-slate-900 border-violet-500/30",
    chip: "bg-violet-300 text-violet-950",
    roast: "bg-violet-100 border-violet-300 text-violet-950",
  },
};

function StatBlock({
  theme,
  emoji,
  title,
  kicker,
  roast,
  children,
}: {
  theme: Theme;
  emoji: string;
  title: string;
  kicker?: string;
  roast?: string | null;
  children: React.ReactNode;
}) {
  const t = THEMES[theme];
  return (
    <Reveal className="flex flex-col gap-2.5">
      <section className={`rounded-3xl border p-5 sm:p-6 text-white shadow-lg flex flex-col gap-5 ${t.card}`}>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-black text-lg sm:text-xl flex items-center gap-2">
            <span aria-hidden="true">{emoji}</span>
            <span>{title}</span>
          </h3>
          {kicker && <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${t.chip}`}>{kicker}</span>}
        </header>
        {children}
      </section>
      {roast && (
        <p className={`rounded-2xl border px-4 py-3 text-sm sm:text-base font-bold leading-relaxed ${t.roast}`}>
          <span aria-hidden="true">🎤 </span>
          {roast}
        </p>
      )}
    </Reveal>
  );
}

function BigStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/10 border border-white/10 p-3 sm:p-4 flex flex-col gap-0.5 min-w-0">
      <span className="text-[11px] font-bold text-white/60">{label}</span>
      <span className="text-xl sm:text-2xl font-black leading-tight">{value}</span>
      {sub && <span className="text-[11px] text-white/60 leading-snug">{sub}</span>}
    </div>
  );
}

/** Animated horizontal bar (width grows once visible). */
function Bar({ percent, className }: { percent: number; className: string }) {
  const { ref, seen } = useInView<HTMLDivElement>();
  const w = Math.max(0, Math.min(100, percent));
  return (
    <div ref={ref} className="w-full h-3 bg-white/15 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-[width] duration-1000 ease-out motion-reduce:transition-none ${className}`}
        style={{ width: seen ? `${Math.max(w, w > 0 ? 3 : 0)}%` : "0%" }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────
// Free quantitative cards
// ─────────────────────────────────────────────

function TalkAndStartersCard({ m, roast }: { m: ChatMetrics; roast?: string | null }) {
  const { t, locale } = useReportI18n();
  const starters = m.conversationStarters;
  return (
    <StatBlock theme="sky" emoji="💬" title={t.talkTitle} kicker={t.talkKicker} roast={roast}>
      <div className="flex flex-col gap-3">
        <span className="text-xs font-bold text-white/70">{t.talkShare}</span>
        {m.participantBreakdown.map((p, i) => (
          <div key={p.name} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
              <span className={personColor(i).text}>{p.name}</span>
              <span className="font-mono text-white/80">
                {p.percentage}% · {fillString(t.messages, { count: p.messages.toLocaleString(locale) })}
              </span>
            </div>
            <Bar percent={p.percentage} className={personColor(i).bar} />
          </div>
        ))}
      </div>

      {starters.totalStarts > 0 && (
        <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
          <span className="text-xs font-bold text-white/70">
            {fillString(t.startersTitle, { hours: starters.silenceThresholdHours, count: starters.totalStarts })}
          </span>
          {starters.byParticipant.map((p, i) => (
            <div key={p.name} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
                <span className={personColor(i).text}>{p.name}</span>
                <span className="font-mono text-white/80">
                  {p.percentage}% · {fillString(t.opens, { count: p.starts })}
                </span>
              </div>
              <Bar percent={p.percentage} className={personColor(i).bar} />
            </div>
          ))}
        </div>
      )}
    </StatBlock>
  );
}

function NicknamesCard({ m }: { m: ChatMetrics }) {
  const { t } = useReportI18n();
  const withNick = m.nicknames.filter((n) => n.nickname);
  if (withNick.length === 0) return null;
  return (
    <StatBlock theme="pink" emoji="🏷️" title={t.nicknamesTitle} kicker={t.nicknamesKicker}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {m.nicknames.map((n, i) => (
          <div key={n.name} className="rounded-2xl bg-white/10 border border-white/10 p-4 flex flex-col gap-1">
            <span className={`text-xs font-bold ${personColor(i).text}`}>{fillString(t.calls, { name: n.name })}</span>
            {n.nickname ? (
              <>
                <span className="text-2xl sm:text-3xl font-black">&ldquo;{n.nickname}&rdquo;</span>
                <span className="text-xs text-white/70 font-mono">{fillString(t.times, { count: n.count })}</span>
              </>
            ) : (
              <span className="text-sm font-bold text-white/60">{t.noNickname}</span>
            )}
          </div>
        ))}
      </div>
    </StatBlock>
  );
}

function HourlyChart({ hourly, peakHour, lateStart }: { hourly: number[]; peakHour: number | null; lateStart: number }) {
  const { t, locale, dir } = useReportI18n();
  const { ref, seen } = useInView<HTMLDivElement>();
  const max = Math.max(1, ...hourly);
  return (
    <div ref={ref} dir="ltr" className="flex flex-col gap-1.5">
      <div className="flex items-end gap-[3px] h-36 sm:h-44">
        {hourly.map((n, h) => {
          const isPeak = h === peakHour;
          const late = h >= lateStart;
          return (
            <div
              key={h}
              className="flex-1 h-full flex items-end"
              title={`${fmtHour(h)} · ${fillString(t.messages, { count: n.toLocaleString(locale) })}`}
            >
              <div
                className={`w-full rounded-t-md transition-[height] duration-1000 ease-out motion-reduce:transition-none ${
                  isPeak ? "bg-amber-300" : late ? "bg-violet-400" : "bg-white/40"
                }`}
                style={{ height: seen ? `${n === 0 ? 2 : Math.max(4, (n / max) * 100)}%` : "0%" }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-[3px] text-[10px] text-white/60 font-mono">
        {hourly.map((_, h) => (
          <span key={h} className="flex-1 text-center">
            {h % 6 === 0 || h === 23 ? h : ""}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-white/70 pt-1" dir={dir}>
        <span className="flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-amber-300" /> {t.peakHourLegend}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-violet-400" /> {fillString(t.nightLegend, { hour: lateStart })}
        </span>
      </div>
    </div>
  );
}

function RhythmCard({ m, roast }: { m: ChatMetrics; roast?: string | null }) {
  const { t, locale } = useReportI18n();
  const r = m.activityRhythm;
  if (!r) return null;
  return (
    <StatBlock theme="amber" emoji="⏱️" title={t.rhythmTitle} kicker={t.rhythmKicker} roast={roast}>
      <div className="grid grid-cols-2 gap-3">
        {r.peakDay && (
          <BigStat
            label={t.peakDay}
            value={fillString(t.messages, { count: r.peakDay.messages.toLocaleString(locale) })}
            sub={fmtDate(r.peakDay.date, locale)}
          />
        )}
        {r.longestSilence && (
          <BigStat
            label={t.longestSilence}
            value={
              r.longestSilence.days >= 1
                ? fillString(t.days, { count: r.longestSilence.days })
                : fillString(t.hours, { count: r.longestSilence.hours })
            }
            sub={fillString(t.dateRange, {
              from: fmtDate(r.longestSilence.from.slice(0, 10), locale),
              to: fmtDate(r.longestSilence.to.slice(0, 10), locale),
            })}
          />
        )}
        {r.longestStreak && (
          <BigStat
            label={t.streak}
            value={fillString(t.streakValue, { count: r.longestStreak.days })}
            sub={fillString(t.dateRange, {
              from: fmtDate(r.longestStreak.startDate, locale),
              to: fmtDate(r.longestStreak.endDate, locale),
            })}
          />
        )}
        <BigStat
          label={fillString(t.lateMessages, { hour: r.lateNightStartHour })}
          value={`${r.lateNightPercentage}%`}
          sub={r.peakHour ? fillString(t.peakHourIs, { hour: fmtHour(r.peakHour.hour) }) : undefined}
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
        <span className="text-xs font-bold text-white/70">{t.byHour}</span>
        <HourlyChart hourly={r.hourly} peakHour={r.peakHour?.hour ?? null} lateStart={r.lateNightStartHour} />
      </div>
    </StatBlock>
  );
}

function LongestMessagesCard({ m, roast }: { m: ChatMetrics; roast?: string | null }) {
  const { t, locale } = useReportI18n();
  if (m.longestMessages.length === 0) return null;
  return (
    <StatBlock theme="emerald" emoji="📜" title={t.longestTitle} kicker={t.longestKicker} roast={roast}>
      <ChatPane>
        {m.longestMessages.map((l, i) => (
          <ChatBubble
            key={l.name}
            sender={l.name}
            mine={i % 2 === 0}
            text={l.text}
            meta={`${fillString(t.words, { count: l.wordCount })}${l.date ? ` · ${fmtDate(l.date, locale)}` : ""}`}
            clamp
          />
        ))}
      </ChatPane>
    </StatBlock>
  );
}

function BookendList({ items, names }: { items: BookendMessage[]; names: string[] }) {
  const { locale } = useReportI18n();
  return (
    <ChatPane>
      {items.map((b, i) => (
        <ChatBubble
          key={i}
          sender={b.sender}
          mine={names.indexOf(b.sender) % 2 === 0}
          text={b.text}
          meta={b.date ? fmtDate(b.date, locale) : b.time}
          clamp
        />
      ))}
    </ChatPane>
  );
}

function TimelineCard({ m }: { m: ChatMetrics }) {
  const { t } = useReportI18n();
  if (m.timeline.first.length === 0) return null;
  const names = m.participantBreakdown.map((p) => p.name);
  return (
    <StatBlock theme="violet" emoji="🎞️" title={t.timelineTitle} kicker={t.timelineKicker}>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-black text-violet-200">{t.startedHere}</span>
        <BookendList items={m.timeline.first} names={names} />
      </div>
      <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
        <span className="text-sm font-black text-violet-200">{t.endsHere}</span>
        <BookendList items={m.timeline.last} names={names} />
      </div>
    </StatBlock>
  );
}

export function FreeStatsCards({ metrics, roasts }: { metrics: ChatMetrics; roasts?: StatsRoasts | null }) {
  return (
    <div className="flex flex-col gap-6">
      <TalkAndStartersCard m={metrics} roast={roasts?.talk_ratio_roast} />
      <NicknamesCard m={metrics} />
      <RhythmCard m={metrics} roast={roasts?.rhythm_roast} />
      <LongestMessagesCard m={metrics} roast={roasts?.longest_message_roast} />
      <TimelineCard m={metrics} />
    </div>
  );
}

// ─────────────────────────────────────────────
// Premium pieces
// ─────────────────────────────────────────────

function toxicityColor(p: number): string {
  if (p >= 75) return "bg-rose-500";
  if (p >= 45) return "bg-amber-400";
  return "bg-emerald-400";
}

export function ToxicityBars({ metrics }: { metrics: ToxicityMetric[] }) {
  return (
    <div className="flex flex-col gap-4">
      {metrics.map((t, i) => (
        <Reveal key={i} className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-col gap-2.5 shadow-md">
          <div className="flex items-baseline justify-between gap-3">
            <h4 className="font-black text-sm sm:text-base">{t.label}</h4>
            <span className="font-black text-2xl font-mono">{t.percentage}%</span>
          </div>
          <Bar percent={t.percentage} className={toxicityColor(t.percentage)} />
          <p className="text-sm text-slate-300 leading-relaxed">{t.roast}</p>
        </Reveal>
      ))}
    </div>
  );
}

export function EvidenceBubble({ quote, mine }: { quote: EvidenceQuote; mine?: boolean }) {
  return (
    <ChatPane>
      <ChatBubble sender={quote.sender} text={quote.text} mine={mine} />
    </ChatPane>
  );
}

export function AwardCards({ awards }: { awards: ChatAward[] }) {
  const icons = ["🏆", "🥇", "🎖️", "👑"];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {awards.map((a, i) => (
        <Reveal
          key={i}
          className="rounded-3xl bg-gradient-to-br from-amber-100 via-yellow-50 to-amber-200 border-2 border-amber-300 p-5 flex flex-col items-center text-center gap-2 shadow-md"
        >
          <span className="text-5xl" aria-hidden="true">
            {icons[i % icons.length]}
          </span>
          <h4 className="font-black text-lg text-amber-950 leading-tight">{a.award_title}</h4>
          <span className="px-3 py-1 rounded-full bg-slate-900 text-amber-300 font-black text-sm">{a.winner}</span>
          <p className="text-sm text-amber-950/80 leading-relaxed">{a.reason}</p>
        </Reveal>
      ))}
    </div>
  );
}
