"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  TeaserResponseData,
  FreeContent,
  PremiumContent,
  ParticipantStat,
} from "@/lib/types";
import {
  AwardCards,
  ChatBubble,
  EvidenceBubble,
  FreeStatsCards,
  Reveal,
  ToxicityBars,
} from "./ReportSections";
import {
  ChapterHeader,
  Cliffhanger,
  NextChapterButton,
  SecondProfileLock,
  UnlockCta,
} from "./PrePaywall";
import ShareReport from "./ShareReport";
import { buildShareTitle, fillString, getUiStrings } from "@/lib/reportStrings";
import { DEFAULT_LANGUAGE, directionFor, findPreset } from "@/lib/languages";
import { ReportI18nProvider } from "./ReportI18n";
import LanguageSwitcher from "./LanguageSwitcher";
import { useAppI18n } from "../../AppI18n";
import { errorText, ErrorInfo } from "@/lib/appStrings";
import { apiError, toErrorInfo } from "@/lib/errors";

/** A typed language's tag comes from the model, so check it before handing it to Intl. */
function safeLocale(tag?: string): string {
  try {
    return (tag && Intl.getCanonicalLocales(tag)[0]) || "en-GB";
  } catch {
    return "en-GB";
  }
}

export default function SummaryClient({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const app = useAppI18n();
  const { setLanguage, registerReportSwitcher } = app;

  const urlToken = searchParams.get("token");
  const urlSessionId = searchParams.get("session_id");
  const isCanceled = searchParams.get("canceled");
  const isSimulatedPayment = searchParams.get("simulate_payment");
  const urlLang = searchParams.get("lang");

  const [data, setData] = useState<TeaserResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorInfo | null>(null);

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<ErrorInfo | null>(null);

  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);

  // Free readers unlock the story one chapter at a time; a canceled checkout returns to the end
  const [chapter, setChapter] = useState(isCanceled ? 3 : 1);

  const goToChapter = (next: number) => {
    setChapter(next);
    // Wait for the chapter to mount before scrolling to it
    setTimeout(() => document.getElementById(`chapter-${next}`)?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  // Fetch summary data
  const fetchSummary = async (showLoading = true, lang = urlLang) => {
    if (showLoading) setLoading(true);
    try {
      let endpoint = `/api/summary/${id}`;
      const queryParams = new URLSearchParams();

      if (urlToken) {
        queryParams.set("token", urlToken);
      } else if (urlSessionId) {
        queryParams.set("session_id", urlSessionId);
      }
      if (lang) queryParams.set("lang", lang);

      if (queryParams.toString()) {
        endpoint += `?${queryParams.toString()}`;
      }

      const res = await fetch(endpoint);
      const json = await res.json();

      if (!res.ok) {
        throw apiError(json);
      }

      setData(json);

      if (urlSessionId && !json.paid) {
        setIsVerifyingPayment(true);
      } else if (json.paid) {
        setIsVerifyingPayment(false);
      }
    } catch (err: any) {
      setError(toErrorInfo(err));
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary(true);
  }, [id, urlToken, urlSessionId]);

  // Translate (cached on the server), then show it without resetting the reader's place
  const switchLanguage = async (next: string) => {
    const res = await fetch(`/api/summary/${id}/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(errorText(app.language, toErrorInfo(apiError(json))));
    await fetchSummary(false, json.language);
    setLanguage(json.language);
    const url = new URL(window.location.href);
    url.searchParams.set("lang", json.language);
    window.history.replaceState(null, "", url);
  };

  // The site follows the language of the report on screen, without overwriting the saved preference
  useEffect(() => {
    if (data?.language) setLanguage(data.language, { persist: false });
  }, [data?.language, setLanguage]);

  // ...and the header switcher translates the report, not only the site around it
  const translatable = Boolean(data?.language && data.free_content);
  useEffect(() => {
    if (translatable) return registerReportSwitcher(switchLanguage);
  });

  // Polling every 3 seconds if returning with session_id
  useEffect(() => {
    if (!isVerifyingPayment || data?.paid) return;

    const interval = setInterval(() => {
      fetchSummary(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [isVerifyingPayment, data?.paid, urlLang]);

  // Everything inside the report follows its language and direction
  const language = data?.language || DEFAULT_LANGUAGE;
  const t = getUiStrings(language, data?.ui);
  const dir = directionFor(language, data?.free_content?.opening_intro);
  const locale = findPreset(language)?.locale || safeLocale(data?.ui?.locale);

  // MOCK PAYMENT MODE: unlocks the report without charging
  const handleCheckout = async () => {
    setIsCheckingOut(true);
    setCheckoutError(null);

    try {
      const [res] = await Promise.all([
        fetch("/api/simulate-pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        }),
        new Promise((resolve) => setTimeout(resolve, 500)),
      ]);
      const json = await res.json();
      if (!res.ok || !json.token) {
        throw apiError(json);
      }

      const langQuery = data?.language ? `&lang=${encodeURIComponent(data.language)}` : "";
      const fullRes = await fetch(`/api/summary/${id}?token=${json.token}${langQuery}`);
      const full = await fullRes.json();
      if (!fullRes.ok) {
        throw apiError(full);
      }
      setData(full);
      setTimeout(() => document.getElementById("premium")?.scrollIntoView({ behavior: "smooth" }), 60);
    } catch (err: any) {
      console.error(err);
      setCheckoutError(toErrorInfo(err));
    } finally {
      setIsCheckingOut(false);
    }
  };

  // REAL STRIPE CHECKOUT (re-enable by replacing the mock handler above)
  //   // Handle Checkout initiation
  //   const handleCheckout = async () => {
  //     setIsCheckingOut(true);
  //     setCheckoutError(null);
  //
  //     try {
  //       const res = await fetch("/api/checkout", {
  //         method: "POST",
  //         headers: { "Content-Type": "application/json" },
  //         body: JSON.stringify({ id }),
  //       });
  //
  //       const json = await res.json();
  //
  //       if (!res.ok) {
  //         throw new Error(json.error || "שגיאה ביצירת קישור לתשלום");
  //       }
  //
  //       if (json.alreadyPaid && json.redirectUrl) {
  //         window.location.href = json.redirectUrl;
  //         return;
  //       }
  //
  //       if (json.url) {
  //         window.location.href = json.url;
  //       } else {
  //         throw new Error("לא התקבל קישור תשלום");
  //       }
  //     } catch (err: any) {
  //       console.error(err);
  //       setCheckoutError(err.message || "שגיאה בפתיחת עמוד התשלום");
  //       setIsCheckingOut(false);
  //     }
  //   };

  // Local simulated payment confirmation
  const handleSimulatePaymentConfirm = async () => {
    try {
      setIsCheckingOut(true);
      const res = await fetch("/api/simulate-pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          session_id: urlSessionId || "dev_session_manual",
        }),
      });

      const json = await res.json();
      if (json.success && json.token) {
        window.location.href = `/summary/${id}?token=${json.token}${urlLang ? `&lang=${encodeURIComponent(urlLang)}` : ""}`;
      } else {
        await fetchSummary(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-4 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-sky-600 border-t-transparent animate-spin" />
        <p className="text-slate-600 font-medium">{app.t.report.loading}</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-3xl">
          ⚠️
        </div>
        <h2 className="text-2xl font-bold text-slate-900">{app.t.report.unavailable}</h2>
        <p className="text-slate-600 text-sm max-w-md">
          {errorText(app.language, error || { code: "reportNotFound" })}
        </p>
        <Link
          href="/"
          className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-all"
        >
          {app.t.report.home}
        </Link>
      </div>
    );
  }

  const isFullPaid = Boolean(data.paid && data.premium_content);
  const premiumContent = data.premium_content;
  const stats = data.stats;
  const paywallTeasers = data.paywall_teasers || [];

  const freeContent = data.free_content;
  if (!freeContent) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-6">
        <h2 className="text-2xl font-bold text-slate-900">{app.t.report.incompleteTitle}</h2>
        <p className="text-slate-600 text-sm max-w-md">{app.t.report.incompleteText}</p>
        <Link href="/" className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm">
          {app.t.report.home}
        </Link>
      </div>
    );
  }

  // Paid reports show everything at once
  const reached = (n: number) => isFullPaid || chapter >= n;
  const lockedPreview = data.locked_preview;
  const shareTitle = buildShareTitle(
    stats?.participants.map((p) => p.name) || [],
    freeContent.headline || data.title,
    t
  );

  return (
    <ReportI18nProvider value={{ t, locale, dir }}>
    <div
      dir={dir}
      lang={locale}
      className={`w-full max-w-3xl mx-auto px-3 sm:px-4 pt-8 sm:pt-12 flex flex-col gap-8 text-start ${!isFullPaid && reached(3) ? "pb-12" : "pb-24"}`}
    >
      {/* Top Bar: Analyze Another Chat */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <Link
          href="/"
          className="text-xs sm:text-sm font-bold text-sky-700 hover:text-sky-900 flex items-center gap-1.5 transition-colors"
        >
          <span>{dir === "rtl" ? "←" : "→"}</span>
          <span>{t.analyzeAnother}</span>
        </Link>

        {isFullPaid ? (
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-1">
            <span>✓</span>
            <span>{t.fullReportOpen}</span>
          </span>
        ) : (
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-xs">
            🔒 {t.freePreview}
          </span>
        )}
      </div>

      {/* Canceled Notice */}
      {isCanceled && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-center gap-2">
          <span>ℹ️</span>
          <span>{t.paymentCanceled}</span>
        </div>
      )}

      {/* Webhook Polling Notice */}
      {isVerifyingPayment && !isFullPaid && (
        <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
            <div className="text-sm font-medium">
              {t.verifyingPayment}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSimulatePaymentConfirm}
            className="px-3.5 py-1.5 rounded-xl bg-sky-600 text-white font-bold text-xs hover:bg-sky-500 transition-all cursor-pointer whitespace-nowrap"
          >
            {t.verifyNow}
          </button>
        </div>
      )}

      {/* Simulated Payment Developer Action Banner */}
      {isSimulatedPayment && !isFullPaid && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <div>
            <strong>{t.devTitle} </strong>
            {t.devText}
          </div>
          <button
            type="button"
            onClick={handleSimulatePaymentConfirm}
            disabled={isCheckingOut}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-900 font-bold hover:bg-amber-400 transition-all whitespace-nowrap cursor-pointer shadow-xs"
          >
            {isCheckingOut ? t.processing : t.devButton}
          </button>
        </div>
      )}

      {data.language && <LanguageSwitcher language={language} onSwitch={switchLanguage} />}

      {/* ========================================================================= */}
      {/* 1. MAIN HEADLINE & INTRO */}
      {/* ========================================================================= */}
      <article className="friendly-card p-6 sm:p-10 shadow-lg border-slate-200 flex flex-col gap-6 relative">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-sky-600 bg-white">
              <Image src="/john.jpg" alt="JOHN Detective" fill className="object-cover" />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-slate-900 text-xs">{t.reportBy} 🔍</span>
              <span className="text-[10px] text-slate-400">
                {new Date(data.created_at).toLocaleDateString(locale, {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data.analysis_metadata && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200">
                🎯 {data.analysis_metadata.inferred_relationship}
                {language === "he" && ` (${data.analysis_metadata.grammar_used})`}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 font-bold text-xs border border-sky-100">
              {t.officialRoast}
            </span>
          </div>
        </div>

        {/* Big Provocative Headline */}
        <h1 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight tracking-tight">
          {freeContent.headline || data.title}
        </h1>

        {/* Opening Intro */}
        <div className="text-slate-700 text-base sm:text-lg leading-relaxed space-y-4">
          {(freeContent.opening_intro || data.intro)?.split("\n\n").map((para, i) => (
            <p key={i} className="font-normal text-slate-700">
              {para}
            </p>
          ))}
        </div>

        {/* ========================================================================= */}
        {/* FREE QUANTITATIVE STORY CARDS (+ AI one-liners from stats_roasts) */}
        {/* ========================================================================= */}
        <div id="chapter-1" className="scroll-mt-24" />
        {!isFullPaid && (
          <ChapterHeader chapter={1} title={t.chapter1Title} sub={t.chapter1Sub} />
        )}
        {data.metrics ? (
          <>
            <div className="flex items-center justify-between gap-2 pt-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.numbersTitle} 📊</h2>
              {stats && (
                <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
                  {fillString(t.messagesChecked, { count: stats.totalMessages.toLocaleString(locale) })}
                </span>
              )}
            </div>
            <FreeStatsCards metrics={data.metrics} roasts={data.stats_roasts} />
          </>
        ) : (
          stats &&
          stats.participants.length > 0 && (
            <div className="mt-2 p-5 rounded-2xl bg-slate-900 text-white flex flex-col gap-3">
              <h3 className="font-black text-sm sm:text-base">📊 {fillString(t.whoChats, { count: stats.totalMessages })}</h3>
              {stats.participants.map((p) => (
                <div key={p.name} className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs font-bold">
                    <span>{p.name}</span>
                    <span className="font-mono text-slate-300">
                      {p.count} ({p.percentage}%)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full bg-sky-400 rounded-full" style={{ width: `${Math.max(p.percentage, 4)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* ========================================================================= */}
        {/* FREE CONTENT: AI ROAST (The Group Story + Primary User Profile) */}
        {/* ========================================================================= */}
        {!reached(2) && (
          <NextChapterButton
            hook={t.next1Hook}
            label={t.next1Label}
            onClick={() => goToChapter(2)}
          />
        )}

        {reached(2) && (
        <div id="chapter-2" className="scroll-mt-24 flex flex-col gap-6 mt-2">
          {!isFullPaid && (
            <ChapterHeader chapter={2} title={t.chapter2Title} sub={t.chapter2Sub} />
          )}
          {/* Group Story & Dynamic Analysis Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 text-white flex flex-col gap-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">📖</span>
                <h3 className="font-black text-base sm:text-lg text-white">
                  {t.groupStory} {freeContent.dynamic_analysis.section_title}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                {t.freeTaste} ✓
              </span>
            </div>

            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              {freeContent.dynamic_analysis.intro_text}
            </p>

            {/* WhatsApp-style proof quotes */}
            {freeContent.dynamic_analysis.proof_quotes &&
              freeContent.dynamic_analysis.proof_quotes.length > 0 && (
                <div className="flex flex-col gap-2.5 my-1">
                  <span className="text-[11px] font-bold text-slate-400">
                    {t.proofLabel}
                  </span>
                  <div className="flex flex-col gap-2">
                    {freeContent.dynamic_analysis.proof_quotes.map((q, qIdx) => (
                      <Reveal key={qIdx} delay={400 + qIdx * 700} className="flex flex-col">
                        <ChatBubble sender={q.sender} text={q.text} meta={q.context} mine={qIdx % 2 === 0} />
                      </Reveal>
                    ))}
                  </div>
                </div>
              )}

            <p className="text-amber-300 text-sm sm:text-base font-bold leading-relaxed border-t border-slate-700 pt-3">
              {freeContent.dynamic_analysis.punchline_text}
            </p>
          </div>

          {!reached(3) && (
            <NextChapterButton
              hook={t.next2Hook}
              label={t.next2Label}
              onClick={() => goToChapter(3)}
            />
          )}
        </div>
        )}

        {reached(3) && (
        <div id="chapter-3" className="scroll-mt-24 flex flex-col gap-6">
          {!isFullPaid && (
            <ChapterHeader chapter={3} title={t.chapter3Title} sub={t.chapter3Sub} />
          )}
          {/* Primary User Profile (The Person who talks the most in the group) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col gap-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🏆</span>
                <div>
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
                    {t.lineupTopTalker}
                  </span>
                  <h3 className="font-black text-slate-900 text-lg sm:text-xl">
                    {freeContent.primary_user_profile.user_name}
                  </h3>
                </div>
              </div>
              <span className="bg-amber-400 text-slate-900 font-bold text-xs px-3 py-1 rounded-full shadow-2xs">
                {freeContent.primary_user_profile.roast_title}
              </span>
            </div>
            <p className="text-slate-700 text-sm sm:text-base leading-relaxed">
              {freeContent.primary_user_profile.psychological_analysis}
            </p>
          </div>

          <ShareReport id={id} title={shareTitle} language={language} />
        </div>
        )}

        {/* ========================================================================= */}
        {/* HARD PAYWALL: the unpaid page ends at this card. Render nothing below it. */}
        {/* ========================================================================= */}
        {!isFullPaid && reached(3) && (
          <div id="chapter-4" data-hard-paywall className="scroll-mt-24 flex flex-col gap-6">
            <ChapterHeader chapter={4} title={t.chapter4Title} sub={t.chapter4Sub} />
            <Cliffhanger totalMessages={stats?.totalMessages} metrics={data.metrics} />
            {lockedPreview ? (
              <SecondProfileLock
                profile={lockedPreview.profile}
                messageCount={stats?.participants.find((p) => p.name === lockedPreview.profile.user_name)?.count}
                teaser={paywallTeasers[0]}
                onUnlock={handleCheckout}
                busy={isCheckingOut}
                error={checkoutError && errorText(app.language, checkoutError)}
              />
            ) : (
              <UnlockCta onUnlock={handleCheckout} busy={isCheckingOut} error={checkoutError && errorText(app.language, checkoutError)} />
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* IF PAID: THE FULL PREMIUM CONTENT */}
        {/* ========================================================================= */}
        {isFullPaid && premiumContent && (
          <div id="premium" className="scroll-mt-24 border-t border-slate-200 pt-8 flex flex-col gap-10">
            {/* 1. Secondary User Profile */}
            <Reveal>
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-sky-100 pb-2">
                  <span className="text-2xl">🎭</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                    {fillString(t.lineupOf, { name: premiumContent.secondary_user_profile.user_name })}
                  </h2>
                </div>
                <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200 shadow-xs flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-slate-900 text-lg">
                      {premiumContent.secondary_user_profile.user_name}
                    </h3>
                    <span className="px-3 py-1 rounded-full bg-amber-300 text-slate-900 font-bold text-xs">
                      {premiumContent.secondary_user_profile.roast_title}
                    </span>
                  </div>
                  <p className="text-slate-700 text-sm sm:text-base leading-relaxed">
                    {premiumContent.secondary_user_profile.psychological_analysis}
                  </p>
                </div>
              </section>
            </Reveal>

            {premiumContent.additional_profiles?.map((profile) => (
              <Reveal key={profile.user_name}>
                <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-sky-100 pb-2">
                  <span className="text-2xl">🎭</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">{fillString(t.lineupOf, { name: profile.user_name })}</h2>
                </div>
                  <div className="p-5 sm:p-6 rounded-3xl bg-sky-50 border border-sky-200 flex flex-col gap-3">
                    <span className="self-start px-3 py-1 rounded-full bg-amber-300 text-slate-900 font-bold text-xs">
                      {profile.roast_title}
                    </span>
                    <p className="text-slate-700 text-sm sm:text-base leading-relaxed">{profile.psychological_analysis}</p>
                  </div>
                </section>
              </Reveal>
            ))}

            {premiumContent.relationship_deep_dive && (
              <Reveal>
                <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-sky-100 pb-2">
                  <span className="text-2xl">🧠</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.deepDive}</h2>
                </div>
                  <p className="whitespace-pre-line text-slate-700 text-sm sm:text-base leading-relaxed">
                    {premiumContent.relationship_deep_dive}
                  </p>
                </section>
              </Reveal>
            )}

            {/* 2. Toxicity metrics */}
            {premiumContent.toxicity_metrics && premiumContent.toxicity_metrics.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-rose-100 pb-2">
                  <span className="text-2xl">☣️</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.toxicityTitle}</h2>
                </div>
                <ToxicityBars metrics={premiumContent.toxicity_metrics} />
              </section>
            )}

            {/* 3. Toxic traits with evidence */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-rose-100 pb-2">
                <span className="text-2xl">🚩</span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.redFlagsTitle}</h2>
              </div>
              <div className="grid grid-cols-1 gap-4">
                {premiumContent.toxic_traits.map((trait, idx) => (
                  <Reveal
                    key={idx}
                    className="p-5 rounded-3xl bg-rose-50/70 border border-rose-200 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-rose-500 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <h4 className="font-black text-slate-900 text-base sm:text-lg">{trait.trait_name}</h4>
                    </div>
                    <p className="text-slate-700 text-sm sm:text-base leading-relaxed">{trait.explanation}</p>
                    {trait.evidence_quote && (
                      <EvidenceBubble quote={trait.evidence_quote} mine={idx % 2 === 0} />
                    )}
                  </Reveal>
                ))}
              </div>
            </section>

            {premiumContent.red_flags_verdict && (
              <Reveal className="p-6 rounded-3xl bg-rose-600 text-white flex flex-col gap-2">
                <h3 className="font-black text-base sm:text-lg">🚩 {t.redFlagsVerdictTitle}</h3>
                <p className="text-sm sm:text-base leading-relaxed">{premiumContent.red_flags_verdict}</p>
              </Reveal>
            )}

            {premiumContent.quote_receipts && premiumContent.quote_receipts.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-amber-100 pb-2">
                  <span className="text-2xl">🧾</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.receiptsTitle}</h2>
                </div>
                {premiumContent.quote_receipts.map((receipt, idx) => (
                  <Reveal key={idx} className="flex flex-col gap-2">
                    <EvidenceBubble quote={receipt} mine={idx % 2 === 0} />
                    <p className="text-slate-700 text-sm sm:text-base leading-relaxed font-medium">🎤 {receipt.roast}</p>
                  </Reveal>
                ))}
              </section>
            )}

            {/* 4. Chat awards */}
            {premiumContent.chat_awards && premiumContent.chat_awards.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-amber-100 pb-2">
                  <span className="text-2xl">🏆</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">{t.awardsTitle}</h2>
                </div>
                <AwardCards awards={premiumContent.chat_awards} />
              </section>
            )}

            {/* 5. The Unspoken Truth + Final Verdict */}
            <Reveal>
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-amber-100 pb-2">
                  <span className="text-2xl">🐘</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                    {t.elephantTitle}
                  </h2>
                </div>
                <div className="p-6 rounded-3xl bg-amber-50/70 border border-amber-200">
                  <p className="text-slate-800 text-sm sm:text-base leading-relaxed font-medium">
                    {premiumContent.the_unspoken_truth}
                  </p>
                </div>
              </section>
            </Reveal>

            {premiumContent.standup_roast && (
              <Reveal>
                <section className="p-6 sm:p-8 rounded-3xl bg-slate-950 text-white flex flex-col gap-4 shadow-xl">
                  <h2 className="text-xl sm:text-2xl font-black">🎤 {t.standupTitle}</h2>
                  <p className="whitespace-pre-line text-slate-200 text-sm sm:text-base leading-loose">
                    {premiumContent.standup_roast}
                  </p>
                </section>
              </Reveal>
            )}

            <Reveal>
              <section className="p-6 sm:p-8 rounded-3xl bg-slate-900 text-white flex flex-col gap-4 shadow-xl">
                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-amber-400 bg-white shrink-0">
                    <Image src="/john.jpg" alt="JOHN" fill className="object-cover" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-white">{t.verdictTitle} 🔮</h3>
                    <span className="text-xs text-amber-300 font-mono">{t.verdictSub}</span>
                  </div>
                </div>
                <p className="text-slate-200 text-sm sm:text-base leading-relaxed">{premiumContent.final_verdict}</p>
                <div className="flex items-center justify-between border-t border-slate-800 pt-4 text-xs">
                  <span className="font-bold text-amber-400">{t.detectiveJohn} 🔍</span>
                  <span className="text-slate-400">{t.verifiedReport}</span>
                </div>
              </section>
            </Reveal>

            {/* Actions: Print & New chat */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium transition-all cursor-pointer"
              >
                🖨️ {t.printPdf}
              </button>

              <Link
                href="/"
                className="text-xs sm:text-sm text-sky-700 hover:underline font-bold"
              >
                + {t.analyzeAnother}
              </Link>
            </div>
          </div>
        )}

        {/* Bottom share button: paid only, so nothing follows the paywall */}
        {isFullPaid && <ShareReport id={id} title={shareTitle} language={language} />}
      </article>

      {/* Sticky Watermark Footer */}
      <div className="fixed bottom-3 right-1/2 translate-x-1/2 z-30 pointer-events-none">
        <div className="bg-slate-900/80 backdrop-blur-md text-white/90 border border-slate-700/60 px-4 py-1.5 rounded-full text-[11px] font-bold shadow-lg flex items-center gap-2">
          <span>🔍</span>
          <span>JOHN • Chat Roast Private Report</span>
        </div>
      </div>
    </div>
    </ReportI18nProvider>
  );
}
