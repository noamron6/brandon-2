import { NextRequest, NextResponse } from "next/server";
import { translateStrings, translateUiStrings } from "@/lib/ai";
import { getSummaryRaw, getTranslation, saveTranslation } from "@/lib/db";
import { DEFAULT_LANGUAGE, findPreset, normalizeLanguage } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 60;

/** AI-written parts of the stored teaser. Stats and metrics are computed from the chat and stay. */
const FREE_KEYS = ["title", "intro", "analysis_metadata", "stats_roasts", "free_content", "paywall_teasers"];
/** Verbatim quotes, names and numbers are never sent for translation. */
const KEEP = new Set(["text", "sender", "context", "user_name", "winner", "percentage"]);

function collect(node: unknown, path: string, out: Record<string, string>) {
  if (typeof node === "string") {
    if (node.trim()) out[path] = node;
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (!KEEP.has(key)) collect(value, path ? `${path}.${key}` : key, out);
    }
  }
}

function apply(target: any, translated: Record<string, string>, prefix: string) {
  for (const [path, value] of Object.entries(translated)) {
    if (!path.startsWith(prefix)) continue;
    const keys = path.slice(prefix.length).split(".");
    const last = keys.pop()!;
    keys.reduce((node, key) => node[key], target)[last] = value;
  }
}

/** Translations in progress, so a double tap doesn't pay for the same one twice. */
const inFlight = new Map<string, Promise<void>>();

async function translateReport(id: string, language: string, freeText: string, paidText: string) {
  const free = JSON.parse(freeText);
  const paid = JSON.parse(paidText);

  const strings: Record<string, string> = {};
  for (const key of FREE_KEYS) collect(free[key], `free.${key}`, strings);
  collect(paid, "paid", strings);

  const [translated, ui] = await Promise.all([
    translateStrings(strings, language),
    findPreset(language) ? null : translateUiStrings(language),
  ]);

  apply(free, translated, "free.");
  apply(paid, translated, "paid.");
  saveTranslation(id, language, JSON.stringify({ ...free, language, ui }), JSON.stringify(paid));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const language = body.language ? normalizeLanguage(body.language) : null;
    if (!language) {
      return NextResponse.json({ code: "customLanguage", error: "שפת הדוח לא תקינה" }, { status: 400 });
    }

    const summary = getSummaryRaw(id);
    if (!summary) {
      return NextResponse.json({ code: "reportNotFound", error: "הדוח לא נמצא" }, { status: 404 });
    }

    const free = JSON.parse(summary.free_text);
    if (!free.free_content) {
      return NextResponse.json({ code: "oldReport", error: "דוח ישן: אי אפשר לתרגם אותו. נתחו את הצ'אט מחדש." }, { status: 400 });
    }

    // The original language and finished translations cost nothing
    if (language !== (free.language || DEFAULT_LANGUAGE) && !getTranslation(id, language)) {
      const key = `${id}:${language}`;
      let job = inFlight.get(key);
      if (!job) {
        const ip =
          req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "127.0.0.1";
        // Its own bucket, so switching language doesn't use up the upload quota
        if (!checkRateLimit(`translate:${ip}`).allowed) {
          return NextResponse.json({ code: "translateLimit", error: "הגעתם למגבלת התרגומים (5 בשעה). נסו שוב מאוחר יותר." }, { status: 429 });
        }
        job = translateReport(id, language, summary.free_text, summary.paid_text).finally(() => inFlight.delete(key));
        inFlight.set(key, job);
      }
      await job;
    }

    return NextResponse.json({ language });
  } catch (error: any) {
    console.error("[API Translate Report] Error:", error.message || error);
    return NextResponse.json({ code: error.code, error: error.message || "שגיאה בתרגום הדוח" }, { status: 500 });
  }
}
