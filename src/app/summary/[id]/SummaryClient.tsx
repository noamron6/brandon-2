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
  LockedDossier,
  NextChapterButton,
  SecondProfileLock,
  UnlockCta,
} from "./PrePaywall";

export default function SummaryClient({ id }: { id: string }) {
  const searchParams = useSearchParams();

  const urlToken = searchParams.get("token");
  const urlSessionId = searchParams.get("session_id");
  const isCanceled = searchParams.get("canceled");
  const isSimulatedPayment = searchParams.get("simulate_payment");

  const [data, setData] = useState<TeaserResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Free readers unlock the story one chapter at a time; a canceled checkout returns to the end
  const [chapter, setChapter] = useState(isCanceled ? 3 : 1);

  const goToChapter = (next: number) => {
    setChapter(next);
    // Wait for the chapter to mount before scrolling to it
    setTimeout(() => document.getElementById(`chapter-${next}`)?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  // Fetch summary data
  const fetchSummary = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      let endpoint = `/api/summary/${id}`;
      const queryParams = new URLSearchParams();

      if (urlToken) {
        queryParams.set("token", urlToken);
      } else if (urlSessionId) {
        queryParams.set("session_id", urlSessionId);
      }

      if (queryParams.toString()) {
        endpoint += `?${queryParams.toString()}`;
      }

      const res = await fetch(endpoint);
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "שגיאה בטעינת הנתונים");
      }

      setData(json);

      if (urlSessionId && !json.paid) {
        setIsVerifyingPayment(true);
      } else if (json.paid) {
        setIsVerifyingPayment(false);
      }
    } catch (err: any) {
      setError(err.message || "שגיאה בטעינת הדוח");
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary(true);
  }, [id, urlToken, urlSessionId]);

  // Polling every 3 seconds if returning with session_id
  useEffect(() => {
    if (!isVerifyingPayment || data?.paid) return;

    const interval = setInterval(() => {
      fetchSummary(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [isVerifyingPayment, data?.paid]);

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
        throw new Error(json.error || "שגיאה בפתיחת הדוח");
      }

      const fullRes = await fetch(`/api/summary/${id}?token=${json.token}`);
      const full = await fullRes.json();
      if (!fullRes.ok) {
        throw new Error(full.error || "שגיאה בטעינת הדוח המלא");
      }
      setData(full);
      setTimeout(() => document.getElementById("premium")?.scrollIntoView({ behavior: "smooth" }), 60);
    } catch (err: any) {
      console.error(err);
      setCheckoutError(err.message || "שגיאה בפתיחת הדוח");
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
        window.location.href = `/summary/${id}?token=${json.token}`;
      } else {
        await fetchSummary(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleCopyLink = () => {
    const fullUrl = window.location.href;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-4 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-sky-600 border-t-transparent animate-spin" />
        <p className="text-slate-600 font-medium">טוען את דוח החקירה של הבלש...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center flex flex-col items-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-3xl">
          ⚠️
        </div>
        <h2 className="text-2xl font-bold text-slate-900">לא ניתן להציג את הדוח</h2>
        <p className="text-slate-600 text-sm max-w-md">{error || "הדוח המבוקש אינו קיים או שפג תוקפו."}</p>
        <Link
          href="/"
          className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-all"
        >
          חזרה לדף הבית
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
        <h2 className="text-2xl font-bold text-slate-900">הדוח הזה אינו שלם</h2>
        <p className="text-slate-600 text-sm max-w-md">לא נמצא תוכן ניתוח שמור עבור הדוח. נסו לנתח את הצ'אט מחדש.</p>
        <Link href="/" className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm">
          חזרה לדף הבית
        </Link>
      </div>
    );
  }

  // Paid reports show everything at once
  const reached = (n: number) => isFullPaid || chapter >= n;
  const lockedPreview = data.locked_preview;

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-8 sm:py-12 flex flex-col gap-8 pb-24">
      {/* Top Bar: Analyze Another Chat */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <Link
          href="/"
          className="text-xs sm:text-sm font-bold text-sky-700 hover:text-sky-900 flex items-center gap-1.5 transition-colors"
        >
          <span>←</span>
          <span>נתח צ'אט נוסף</span>
        </Link>

        {isFullPaid ? (
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-1">
            <span>✓</span>
            <span>דוח פרימיום מלא פתוח</span>
          </span>
        ) : (
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-xs">
            🔒 תצוגה מקדימה חינמית
          </span>
        )}
      </div>

      {/* Canceled Notice */}
      {isCanceled && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-center gap-2">
          <span>ℹ️</span>
          <span>תהליך התשלום בוטל. ניתן לפתוח את הדוח המלא בכל עת.</span>
        </div>
      )}

      {/* Webhook Polling Notice */}
      {isVerifyingPayment && !isFullPaid && (
        <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
            <div className="text-sm font-medium">
              מאמתים את התשלום שלך... הדף יתרענן ברגע שהאימות יושלם.
            </div>
          </div>
          <button
            type="button"
            onClick={handleSimulatePaymentConfirm}
            className="px-3.5 py-1.5 rounded-xl bg-sky-600 text-white font-bold text-xs hover:bg-sky-500 transition-all cursor-pointer whitespace-nowrap"
          >
            אמת תשלום מיד (בדיקה מקומית)
          </button>
        </div>
      )}

      {/* Simulated Payment Developer Action Banner */}
      {isSimulatedPayment && !isFullPaid && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <div>
            <strong>סביבת בדיקה מהירה: </strong>
            לחצו לפתיחת כל פרקי הדוח המלא בסימולציה מיידית.
          </div>
          <button
            type="button"
            onClick={handleSimulatePaymentConfirm}
            disabled={isCheckingOut}
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-900 font-bold hover:bg-amber-400 transition-all whitespace-nowrap cursor-pointer shadow-xs"
          >
            {isCheckingOut ? "מעבד..." : "השלם בדיקת תשלום (20 ₪)"}
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. MAIN HEADLINE & INTRO */}
      {/* ========================================================================= */}
      <article className="friendly-card p-6 sm:p-10 shadow-lg border-slate-200 flex flex-col gap-6 relative">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-sky-600 bg-white">
              <Image src="/jhon.jpg" alt="JHON Detective" fill className="object-cover" />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-slate-900 text-xs">דוח חקירה מאת הבלש JHON 🔍</span>
              <span className="text-[10px] text-slate-400">
                {new Date(data.created_at).toLocaleDateString("he-IL", {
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
                🎯 {data.analysis_metadata.inferred_relationship} ({data.analysis_metadata.grammar_used})
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 font-bold text-xs border border-sky-100">
              Chat Roast רשמי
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
          <ChapterHeader chapter={1} title="קודם כל, העובדות" sub="בלי פרשנויות. רק מה שהטלפון שלכם כבר יודע." />
        )}
        {data.metrics ? (
          <>
            <div className="flex items-center justify-between gap-2 pt-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">המספרים לא משקרים 📊</h2>
              {stats && (
                <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
                  סה״כ {stats.totalMessages.toLocaleString("he-IL")} הודעות נבדקו
                </span>
              )}
            </div>
            <FreeStatsCards metrics={data.metrics} roasts={data.stats_roasts} />
          </>
        ) : (
          stats &&
          stats.participants.length > 0 && (
            <div className="mt-2 p-5 rounded-2xl bg-slate-900 text-white flex flex-col gap-3">
              <h3 className="font-black text-sm sm:text-base">📊 מי חופר יותר? ({stats.totalMessages} הודעות)</h3>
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
            hook="אלה רק המספרים. עוד לא דיברנו על מה שכתבתם."
            label="תראה לי את ההוכחות"
            onClick={() => goToChapter(2)}
          />
        )}

        {reached(2) && (
        <div id="chapter-2" className="scroll-mt-24 flex flex-col gap-6 mt-2">
          {!isFullPaid && (
            <ChapterHeader chapter={2} title="עכשיו, המילים שלכם" sub="ציטוטים אמיתיים. אין לאן לברוח." />
          )}
          {/* Group Story & Dynamic Analysis Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 text-white flex flex-col gap-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">📖</span>
                <h3 className="font-black text-base sm:text-lg text-white">
                  הסיפור על הקבוצה: {freeContent.dynamic_analysis.section_title}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                טעימה חינמית ✓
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
                    הוכחות מהשטח (ציטוטים אמיתיים שנשלחו בצ'אט):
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
              hook="יש מישהו אחד שאחראי לרוב הבלגן הזה. מוכנים לשמוע מי?"
              label="תחשוף את החשוד המרכזי"
              onClick={() => goToChapter(3)}
            />
          )}
        </div>
        )}

        {reached(3) && (
        <div id="chapter-3" className="scroll-mt-24 flex flex-col gap-6">
          {!isFullPaid && (
            <ChapterHeader chapter={3} title="החשוד המרכזי" sub="מי שמדבר הכי הרבה, חוטף ראשון." />
          )}
          {/* Primary User Profile (The Person who talks the most in the group) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col gap-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🏆</span>
                <div>
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
                    מסדר זיהוי • הדמות שהכי מדברת בקבוצה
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

        </div>
        )}

        {/* ========================================================================= */}
        {/* PAYWALL LINE: everything from the second participant's lineup onward is locked */}
        {/* ========================================================================= */}
        {!isFullPaid && reached(3) && (
          <div id="chapter-4" className="scroll-mt-24 flex flex-col gap-6">
            <ChapterHeader chapter={4} title="ועכשיו, הצד השני" sub="מכאן והלאה הכול כבר כתוב. רק מושחר." />
            {lockedPreview && (
              <SecondProfileLock
                profile={lockedPreview.profile}
                messageCount={stats?.participants.find((p) => p.name === lockedPreview.profile.user_name)?.count}
                teaser={paywallTeasers[0]}
                onUnlock={handleCheckout}
                busy={isCheckingOut}
                error={checkoutError}
              />
            )}
            <Cliffhanger totalMessages={stats?.totalMessages} metrics={data.metrics} />
            {lockedPreview ? (
              <LockedDossier preview={lockedPreview} teasers={paywallTeasers} participants={stats?.participants || []} />
            ) : (
              paywallTeasers.map((hint, i) => (
                <p key={i} className="px-4 py-3 rounded-2xl bg-slate-100 border border-slate-200 text-sm font-medium">
                  🔒 {hint}
                </p>
              ))
            )}
            <UnlockCta
              onUnlock={handleCheckout}
              busy={isCheckingOut}
              error={checkoutError}
              otherName={lockedPreview?.profile.user_name}
            />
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
                    מסדר זיהוי: הפרופיל של {premiumContent.secondary_user_profile.user_name}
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
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">מסדר זיהוי: הפרופיל של {profile.user_name}</h2>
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
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">ניתוח העומק של הדינמיקה</h2>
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
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">מד הרעילות</h2>
                </div>
                <ToxicityBars metrics={premiumContent.toxicity_metrics} />
              </section>
            )}

            {/* 3. Toxic traits with evidence */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-rose-100 pb-2">
                <span className="text-2xl">🚩</span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">הדגלים האדומים</h2>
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
                <h3 className="font-black text-base sm:text-lg">🚩 פסק הדין: מי הדגל האדום</h3>
                <p className="text-sm sm:text-base leading-relaxed">{premiumContent.red_flags_verdict}</p>
              </Reveal>
            )}

            {premiumContent.quote_receipts && premiumContent.quote_receipts.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-amber-100 pb-2">
                  <span className="text-2xl">🧾</span>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">הקבלות</h2>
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
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">פרסי הצ'אט</h2>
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
                    הפיל שבחדר (מה שאף אחד מכם לא מעז לומר)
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
                  <h2 className="text-xl sm:text-2xl font-black">🎤 מופע הסטנדאפ המלא</h2>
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
                    <Image src="/jhon.jpg" alt="JHON" fill className="object-cover" />
                  </div>
                  <div>
                    <h3 className="font-black text-base text-white">גזר הדין הסופי: איפה תהיו בעוד 5 שנים? 🔮</h3>
                    <span className="text-xs text-amber-300 font-mono">מסקנות סופיות של החקירה</span>
                  </div>
                </div>
                <p className="text-slate-200 text-sm sm:text-base leading-relaxed">{premiumContent.final_verdict}</p>
                <div className="flex items-center justify-between border-t border-slate-800 pt-4 text-xs">
                  <span className="font-bold text-amber-400">הבלש JHON 🔍</span>
                  <span className="text-slate-400">דוח Chat Roast מאומת</span>
                </div>
              </section>
            </Reveal>

            {/* Actions: Share & Print */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-all flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>{copiedLink ? "✓ הקישור הועתק בהצלחה!" : "🔗 שתף דוח (העתק קישור)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium transition-all cursor-pointer"
                >
                  🖨️ הדפס / שמור כ-PDF
                </button>
              </div>

              <Link
                href="/"
                className="text-xs sm:text-sm text-sky-700 hover:underline font-bold"
              >
                + נתח צ'אט נוסף
              </Link>
            </div>
          </div>
        )}
      </article>

      {/* Sticky Watermark Footer */}
      <div className="fixed bottom-3 right-1/2 translate-x-1/2 z-30 pointer-events-none">
        <div className="bg-slate-900/80 backdrop-blur-md text-white/90 border border-slate-700/60 px-4 py-1.5 rounded-full text-[11px] font-bold shadow-lg flex items-center gap-2">
          <span>🔍</span>
          <span>JHON • Chat Roast Private Report</span>
        </div>
      </div>
    </div>
  );
}
