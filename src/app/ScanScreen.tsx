"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import type { ParsedMessage } from "@/lib/parser";
import { fillString } from "@/lib/reportStrings";
import { useAppI18n } from "./AppI18n";

const SENDER_COLORS = [
  "text-sky-400",
  "text-amber-400",
  "text-pink-400",
  "text-violet-400",
  "text-orange-400",
  "text-lime-400",
];

const FEED_SAMPLE_SIZE = 48;
/** The loop needs one copy of the feed to be taller than the viewport. */
const FEED_MIN_SIZE = 24;
const SECONDS_PER_BUBBLE = 0.28;

/** While the API is still working the counter approaches, but never reaches, this share. */
const WAITING_CEILING = 0.94;
const WAITING_TIME_CONSTANT_MS = 8000;
const MIN_SCAN_MS = 3000;
const FINISH_MS = 900;
const HOLD_AT_TOTAL_MS = 450;

/** Evenly spaced messages, so the feed runs through the whole history. */
function sampleFeed(messages: ParsedMessage[]): ParsedMessage[] {
  if (messages.length === 0) return [];
  const size = Math.min(messages.length, FEED_SAMPLE_SIZE);
  const sample = Array.from(
    { length: size },
    (_, i) => messages[Math.floor((i * messages.length) / size)]
  );
  while (sample.length < FEED_MIN_SIZE) sample.push(...sample.slice(0, size));
  return sample;
}

function clockTime(timestamp: number | null): string {
  if (timestamp === null) return "";
  return new Date(timestamp).toISOString().slice(11, 16);
}

interface ScanScreenProps {
  /** Real messages, as returned by the chat parser. */
  messages: ParsedMessage[];
  /** Sender whose bubbles are drawn as "mine". */
  primarySender: string;
  /** True once the report is ready; the counter then runs to the total. */
  done: boolean;
  /** Called once, after the counter has reached the total. */
  onComplete: () => void;
}

export default function ScanScreen({ messages, primarySender, done, onComplete }: ScanScreenProps) {
  const { t, locale } = useAppI18n();
  const statuses = t.scan.statuses;
  const total = messages.length;
  const [progress, setProgress] = useState(0);
  const [labelIndex, setLabelIndex] = useState(0);

  const doneRef = useRef(done);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    doneRef.current = done;
    onCompleteRef.current = onComplete;
  }, [done, onComplete]);

  useEffect(() => {
    let frame = 0;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let current = 0;
    let finishStart: number | null = null;
    let finishFrom = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      if (finishStart === null && doneRef.current && elapsed >= MIN_SCAN_MS) {
        finishStart = now;
        finishFrom = current;
      }

      if (finishStart === null) {
        current = WAITING_CEILING * (1 - Math.exp(-elapsed / WAITING_TIME_CONSTANT_MS));
      } else {
        const t = Math.min(1, (now - finishStart) / FINISH_MS);
        current = finishFrom + (1 - finishFrom) * (1 - (1 - t) ** 3);
      }
      setProgress(current);

      if (current >= 1) {
        holdTimer = setTimeout(() => onCompleteRef.current(), HOLD_AT_TOTAL_MS);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(holdTimer);
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setLabelIndex((i) => (i + 1) % statuses.length);
    }, 1800);
    return () => clearInterval(interval);
  }, [statuses.length]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Memoised so the per-frame counter updates don't re-render the bubbles.
  const feed = useMemo(() => {
    const sample = sampleFeed(messages);
    const primary = sample.some((m) => m.sender === primarySender)
      ? primarySender
      : messages[0]?.sender;
    const others = [...new Set(messages.map((m) => m.sender))].filter((s) => s !== primary);

    const bubbles = (copy: number) =>
      sample.map((msg, i) => {
        const mine = msg.sender === primary;
        return (
          // Padding, not gap: both copies must be exactly the same height for a seamless loop.
          <div key={`${copy}-${i}`} className={`flex pb-2 ${mine ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[82%] min-w-0 rounded-2xl px-3 py-1.5 text-start shadow-md ${
                mine
                  ? "bg-[#005c4b] text-emerald-50 rounded-se-sm"
                  : "bg-slate-800 text-slate-100 rounded-ss-sm"
              }`}
            >
              {!mine && (
                <div
                  className={`text-[11px] font-bold truncate ${
                    SENDER_COLORS[others.indexOf(msg.sender) % SENDER_COLORS.length]
                  }`}
                >
                  {msg.sender}
                </div>
              )}
              <p dir="auto" className="text-[13px] leading-snug line-clamp-3 [overflow-wrap:anywhere]">
                {msg.text}
              </p>
              <div className="text-[10px] text-white/45 text-end tabular-nums">
                {clockTime(msg.timestamp)}
              </div>
            </div>
          </div>
        );
      });

    const column = (
      <div
        className="scan-feed px-5"
        style={{ animationDuration: `${sample.length * SECONDS_PER_BUBBLE}s` }}
      >
        {bubbles(0)}
        {bubbles(1)}
      </div>
    );

    return (
      <div aria-hidden className="relative flex-1 min-h-0 overflow-hidden">
        {column}
        {/* Lens: a second, synchronised copy of the feed, magnified and clipped to the beam. */}
        <div className="scan-lens absolute inset-0 overflow-hidden bg-[#0b1a2e] brightness-125">
          {column}
        </div>
      </div>
    );
  }, [messages, primarySender]);

  const scanned = Math.floor(progress * total);
  const totalLabel = total.toLocaleString(locale);

  // Portal: <main> is its own stacking context and would sit under the sticky header.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.scan.dialog}
      className="fixed inset-0 z-50 bg-slate-950 text-white animate-rise"
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col overflow-hidden">
        <div className="px-5 pt-6 pb-4 text-center">
          <div className="text-6xl font-black tabular-nums leading-none tracking-tight">
            {scanned.toLocaleString(locale)}
          </div>
          <div className="mt-1 text-sm font-bold text-slate-400">{fillString(t.scan.ofMessages, { total: totalLabel })}</div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={scanned}
            className="mt-4 h-2 rounded-full bg-slate-800"
          >
            <div
              className="h-full rounded-full bg-sky-400 shadow-[0_0_14px_2px_rgba(56,189,248,0.7)]"
              style={{ width: `${progress * 100}%` }}
            />
          </div>

          <p role="status" className="mt-3 min-h-5 text-xs font-bold text-sky-300">
            {statuses[labelIndex]}
          </p>
        </div>

        <div className="relative flex flex-1 min-h-0 flex-col">
          {feed}

          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950 to-transparent" />

          {/* Scanner beam with the Detective John badge */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-28 -translate-y-1/2 border-y border-sky-400/50 shadow-[0_0_30px_rgba(56,189,248,0.25)]">
            <div className="scan-beam absolute inset-x-0 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-sky-300 to-transparent shadow-[0_0_18px_4px_rgba(56,189,248,0.6)]" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="relative h-20 w-20 overflow-hidden rounded-full border-4 border-sky-400 bg-white shadow-[0_0_30px_8px_rgba(56,189,248,0.55)]">
                <Image src="/john.jpg" alt="JOHN Detective" fill sizes="80px" className="object-cover" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
