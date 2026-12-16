"use client";

import React, { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ChatContext, ChatPlatform } from "@/lib/types";
import { preprocessChatText } from "@/lib/preprocess";
import { parseChatHistory, type ParsedMessage } from "@/lib/parser";
import { extractChatFromZip } from "@/lib/unzip";
import ScanScreen from "./ScanScreen";
import LanguageStep, { OTHER_LANGUAGE } from "./LanguageStep";
import { findPreset, normalizeLanguage } from "@/lib/languages";
import { errorText, ErrorInfo, uiLanguage } from "@/lib/appStrings";
import { AppError, apiError, toErrorInfo } from "@/lib/errors";
import { fillString } from "@/lib/reportStrings";
import { SAMPLE_CHATS } from "@/lib/sampleChats";
import { useAppI18n } from "./AppI18n";
import ExportGuideModal from "./ExportGuideModal";

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Wizard Steps: 1: Context & Platform -> 2: Upload -> 3: Data Cleansing & Who are you -> 4: Report language -> 5: Email OTP -> 6: Processing
  const [step, setStep] = useState<number>(1);

  // The site language is the report language. "Other" is a draft until the user continues.
  const { language, setLanguage, t, dir } = useAppI18n();
  const [otherPickedAt, setOtherPickedAt] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState("");
  const pickingOther = otherPickedAt === language;
  const isCustom = !findPreset(language);
  const languageChoice = pickingOther || isCustom ? OTHER_LANGUAGE : language;
  const customLanguage = pickingOther ? customDraft : isCustom ? language : "";
  const reportLanguage = pickingOther ? customDraft.trim() : language;
  const forward = dir === "rtl" ? "←" : "→";
  const back = dir === "rtl" ? "→" : "←";

  // Form State
  const [context, setContext] = useState<ChatContext>("friends");
  const [platform, setPlatform] = useState<ChatPlatform>("whatsapp");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawChatText, setRawChatText] = useState<string>("");
  const [isDragOver, setIsDragOver] = useState(false);

  // Participant cleansing state
  const [detectedNames, setDetectedNames] = useState<string[]>([]);
  const [nameMapping, setNameMapping] = useState<Record<string, string>>({});
  const [userParticipant, setUserParticipant] = useState<string>("");

  // Email & OTP state
  const [email, setEmail] = useState<string>("");
  const [otpCode, setOtpCode] = useState<string>("");
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpDelivery, setOtpDelivery] = useState<{
    delivered: boolean;
    smtpConfigured: boolean;
    demoCode?: string;
  } | null>(null);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);

  // General Loading & Error
  const [isLoading, setIsLoading] = useState(false);
  const [scanMessages, setScanMessages] = useState<ParsedMessage[]>([]);
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const errorMessage = error && errorText(language, error);
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Extract participants when raw chat text changes
  const extractParticipantsFromText = (text: string) => {
    const lines = text.split(/\r?\n/).slice(0, 300);
    const namesSet = new Set<string>();
    const pattern = /^\[?(\d{1,2}[./\-]\d{1,2}[./\-]\d{2,4}[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\]?\s*(?:-|–)?\s*([^:]+):/i;

    for (const line of lines) {
      const match = line.match(pattern);
      if (match) {
        const name = match[2].trim();
        if (name && !name.includes("messages and calls are end-to-end encrypted")) {
          namesSet.add(name);
        }
      } else {
        const colonIdx = line.indexOf(":");
        if (colonIdx > 0 && colonIdx < 25) {
          const name = line.slice(0, colonIdx).trim();
          if (name && !name.includes("[") && !name.includes("http")) {
            namesSet.add(name);
          }
        }
      }
    }

    const foundNames = Array.from(namesSet).slice(0, 8);
    const fallback = SAMPLE_CHATS[uiLanguage(language)].names;
    setDetectedNames(foundNames.length > 0 ? foundNames : fallback);
    setUserParticipant(foundNames[0] || fallback[0]);

    // Initialize mapping
    const initMap: Record<string, string> = {};
    for (const n of foundNames) {
      initMap[n] = n;
    }
    setNameMapping(initMap);
  };

  const handleFileSelected = async (file: File) => {
    setError(null);
    const MAX_SIZE = 5 * 1024 * 1024;
    const fileName = file.name.toLowerCase();
    const isZip = fileName.endsWith(".zip");
    if (!isZip && !fileName.endsWith(".txt")) {
      setError({ code: "badFileType" });
      return;
    }

    let text: string;
    try {
      // A zip is opened here in the browser; only the chat text moves on to the server.
      text = isZip ? await extractChatFromZip(file, MAX_SIZE) : "";
      if (isZip) file = new File([text], "chat.txt", { type: "text/plain" });
      if (file.size > MAX_SIZE) throw new AppError("fileTooLarge");
      if (!isZip) text = await file.text();
    } catch (err: any) {
      setError(err instanceof AppError ? toErrorInfo(err) : { code: "fileRead" });
      return;
    }

    setSelectedFile(file);
    setRawChatText(text);
    extractParticipantsFromText(text);
    setStep(3); // Proceed to Data Cleansing & "Which one is you?"
  };

  const handleLoadSample = () => {
    setError(null);
    setSelectedFile(null);
    const sample = SAMPLE_CHATS[uiLanguage(language)].text;
    setRawChatText(sample);
    extractParticipantsFromText(sample);
    setStep(3); // Proceed to participant setup
  };

  // Step 4: OTP Send
  const handleSendOtp = async () => {
    if (!email || !email.includes("@")) {
      setError({ code: "invalidEmail" });
      return;
    }
    setError(null);
    setIsVerifyingOtp(true);

    try {
      const res = await fetch("/api/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email, language }),
      });
      const data = await res.json();
      if (!res.ok) throw apiError(data);

      setOtpSent(true);
      setOtpDelivery({
        delivered: Boolean(data.delivered),
        smtpConfigured: Boolean(data.smtpConfigured),
        demoCode: data.demoCode,
      });
      setOtpCode(""); // Leave blank so user inputs the code sent to their email
    } catch (err: any) {
      setError(toErrorInfo(err));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Step 4: Verify OTP and Submit for Full AI Analysis
  const handleVerifyOtpAndGenerate = async () => {
    if (!otpCode) {
      setError({ code: "missingCode" });
      return;
    }
    setError(null);
    setIsVerifyingOtp(true);

    try {
      const verifyRes = await fetch("/api/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email, code: otpCode }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) throw apiError(verifyData);

      // Validated! Now submit to AI generator
      // Parsed in the browser exactly as the server does it, so the scanner shows real numbers.
      try {
        const { cleanedText } = preprocessChatText(rawChatText);
        setScanMessages(parseChatHistory(cleanedText, nameMapping, userParticipant).messages);
      } catch {
        setScanMessages([]); // The API rejects the same input and reports why.
      }
      setReportUrl(null);
      setIsLoading(true);
      setStep(6); // Show loading state

      const formData = new FormData();
      if (selectedFile) {
        formData.append("file", selectedFile);
      } else {
        formData.append("text", rawChatText);
      }
      formData.append("context", context);
      formData.append("nameMapping", JSON.stringify(nameMapping));
      formData.append("userParticipant", userParticipant);
      formData.append("email", email);
      formData.append("reportLanguage", reportLanguage);

      const response = await fetch("/api/summarize", {
        method: "POST",
        body: selectedFile
          ? formData
          : JSON.stringify({
              text: rawChatText,
              context,
              nameMapping,
              userParticipant,
              email,
              reportLanguage,
            }),
        headers: selectedFile ? undefined : { "Content-Type": "application/json" },
      });

      const resData = await response.json();
      if (!response.ok) {
        throw apiError(resData);
      }

      // Success -> the scanner finishes its count, then opens the Free Teaser Page.
      setReportUrl(`/summary/${resData.id}`);
    } catch (err: any) {
      setError(toErrorInfo(err));
      setIsLoading(false);
      setStep(5);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleLanguageContinue = () => {
    const normalized = reportLanguage ? normalizeLanguage(reportLanguage) : null;
    if (!normalized) {
      setError({ code: "customLanguage" });
      return;
    }
    setError(null);
    setLanguage(normalized);
    setStep(5);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 flex flex-col gap-8">
      {/* Hero Section */}
      <div className="flex flex-col items-center text-center gap-4">
        <div className="relative group">
          <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full overflow-hidden border-4 border-sky-600 shadow-xl shadow-sky-500/15 relative bg-white">
            <Image
              src="/john.jpg"
              alt="JOHN Detective"
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-300"
              priority
            />
          </div>
          <div className="absolute -bottom-2 right-1/2 translate-x-1/2 bg-amber-400 text-slate-900 font-extrabold text-xs px-3.5 py-1 rounded-full shadow-md border-2 border-white whitespace-nowrap">
            {t.hero.badge} 🔍
          </div>
        </div>

        <div className="max-w-2xl flex flex-col gap-2 mt-2">
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
            {t.hero.title} 🕵️‍♂️
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            {t.hero.subtitle}
          </p>
        </div>

        {/* Progress Step Indicator */}
        <div className="flex flex-wrap justify-center items-center gap-x-2 gap-y-1.5 mt-2 bg-white px-4 py-2 rounded-3xl border border-slate-200 shadow-xs text-xs font-bold text-slate-500">
          {[t.steps.settings, t.steps.upload, t.steps.who, t.steps.language, t.steps.verify].map((label, i) => (
            <React.Fragment key={label}>
              {i > 0 && <span>{forward}</span>}
              <span className={`px-2 py-0.5 rounded-full ${step >= i + 1 ? "bg-sky-600 text-white" : "bg-slate-100"}`}>
                {i + 1}. {label}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* STEP 1: Context & Platform Selection (PRD Section 3.1) */}
      {/* ========================================================================= */}
      {step === 1 && (
        <div className="friendly-card p-6 sm:p-8 flex flex-col gap-6 shadow-md border-slate-200 animate-fadeIn">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <span>🎯</span>
              <span>{t.context.title}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {t.context.subtitle}
            </p>
          </div>

          {/* Context Selection Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: "friends", label: t.context.friends, icon: "🍻", desc: t.context.friendsDesc },
              { id: "couple", label: t.context.couple, icon: "💑", desc: t.context.coupleDesc },
              { id: "best_friends", label: t.context.bestFriends, icon: "🤞", desc: t.context.bestFriendsDesc },
              { id: "family", label: t.context.family, icon: "🏡", desc: t.context.familyDesc },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setContext(item.id as ChatContext)}
                className={`p-4 rounded-2xl border text-start flex flex-col gap-1.5 transition-all cursor-pointer ${
                  context === item.id
                    ? "border-sky-600 bg-sky-50 shadow-xs ring-2 ring-sky-500/20"
                    : "border-slate-200 hover:border-sky-300 bg-slate-50/40"
                }`}
              >
                <span className="text-2xl">{item.icon}</span>
                <span className="font-bold text-slate-900 text-sm">{item.label}</span>
                <span className="text-[11px] text-slate-500">{item.desc}</span>
              </button>
            ))}
          </div>

          {/* Platform Selection */}
          <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700">{t.context.platform}</label>
            <div className="flex flex-wrap gap-2.5">
              {[
                { id: "whatsapp", label: "WhatsApp", icon: "💬" },
                { id: "imessage", label: "iMessage", icon: "🍎" },
                { id: "telegram", label: "Telegram", icon: "✈️" },
                { id: "other", label: t.context.otherPlatform, icon: "📄" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlatform(p.id as ChatPlatform)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    platform === p.id
                      ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <span>{p.icon}</span>
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full py-4 rounded-2xl font-bold text-white bg-sky-600 hover:bg-sky-500 active:scale-[0.99] transition-all shadow-md shadow-sky-500/20 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>{t.context.next}</span>
            <span>{forward}</span>
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: File Upload & Guide (PRD Section 3.1) */}
      {/* ========================================================================= */}
      {step === 2 && (
        <div className="friendly-card p-6 sm:p-8 flex flex-col gap-6 shadow-md border-slate-200 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <span>📁</span>
                <span>{t.upload.title}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {t.upload.subtitle}
              </p>
            </div>

            {/* Guide Button */}
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-all flex items-center gap-1 cursor-pointer"
            >
              <span>📖</span>
              <span>{t.upload.guide}</span>
            </button>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (e.dataTransfer.files?.[0]) handleFileSelected(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
              isDragOver
                ? "border-sky-500 bg-sky-50 scale-[1.01]"
                : "border-slate-300 hover:border-sky-500 hover:bg-slate-50/80 bg-slate-50/40"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.zip,text/plain,application/zip"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileSelected(e.target.files[0]);
              }}
            />

            <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-3xl">
              📂
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="font-bold text-slate-800 text-base sm:text-lg">
                {t.upload.drop}
              </span>
              <span className="text-xs text-slate-500">
                {t.upload.limit}
              </span>
            </div>
          </div>

          {/* Quick Sample Button */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleLoadSample}
              className="text-xs sm:text-sm text-slate-600 hover:text-sky-700 transition-colors flex items-center gap-2 py-1 cursor-pointer"
            >
              <span>💡 {t.upload.sampleQuestion}</span>
              <span className="font-bold text-sky-700 hover:underline">
                {t.upload.sample}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {back} {t.upload.back}
            </button>
          </div>

          {errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2">
              <span>⚠️</span>
              <span>{errorMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: Data Cleansing & "Which one is you?" (PRD Section 3.1) */}
      {/* ========================================================================= */}
      {step === 3 && (
        <div className="friendly-card p-6 sm:p-8 flex flex-col gap-6 shadow-md border-slate-200 animate-fadeIn">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <span>🎭</span>
              <span>{t.who.title}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {t.who.subtitle}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <label className="text-xs font-bold text-slate-700">
              {t.who.label}
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detectedNames.map((origName) => {
                const isSelectedUser = userParticipant === (nameMapping[origName] || origName);
                return (
                  <div
                    key={origName}
                    onClick={() => setUserParticipant(nameMapping[origName] || origName)}
                    className={`group p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      isSelectedUser
                        ? "border-sky-500 bg-sky-50/60 ring-2 ring-sky-500/20"
                        : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/30 active:bg-sky-50"
                    }`}
                  >
                    <div className="flex-1 flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400 font-mono">
                        {fillString(t.who.original, { name: origName.slice(0, 20) })}
                      </span>
                      <input
                        type="text"
                        value={nameMapping[origName] || origName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNameMapping((prev) => ({ ...prev, [origName]: val }));
                          if (isSelectedUser) setUserParticipant(val || origName);
                        }}
                        className="text-sm font-bold text-slate-800 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 focus:outline-sky-500"
                        placeholder={t.who.placeholder}
                      />
                    </div>

                    {/* No onClick of its own: the click bubbles up to the card */}
                    <button
                      type="button"
                      aria-pressed={isSelectedUser}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isSelectedUser
                          ? "bg-sky-600 text-white shadow-xs"
                          : "bg-slate-100 group-hover:bg-slate-200 text-slate-600"
                      }`}
                    >
                      {isSelectedUser ? t.who.isMe : t.who.askMe}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-3 rounded-2xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer text-sm"
            >
              {back} {t.who.changeFile}
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="flex-1 py-3.5 rounded-2xl font-bold text-white bg-sky-600 hover:bg-sky-500 active:scale-[0.99] transition-all shadow-md shadow-sky-500/20 cursor-pointer text-sm"
            >
              {t.who.next} {forward}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 4: Report language */}
      {/* ========================================================================= */}
      {step === 4 && (
        <LanguageStep
          choice={languageChoice}
          custom={customLanguage}
          error={errorMessage}
          onChoice={(choice) => {
            setError(null);
            if (choice === OTHER_LANGUAGE) {
              setOtherPickedAt(language);
            } else {
              setOtherPickedAt(null);
              setLanguage(choice);
            }
          }}
          onCustom={(value) => {
            setCustomDraft(value);
            setOtherPickedAt(language);
          }}
          onBack={() => {
            setError(null);
            setStep(3);
          }}
          onContinue={handleLanguageContinue}
        />
      )}

      {/* ========================================================================= */}
      {/* STEP 5: Lead Collection & OTP Verification (PRD Section 3.1) */}
      {/* ========================================================================= */}
      {step === 5 && (
        <div className="friendly-card p-6 sm:p-8 flex flex-col gap-6 shadow-md border-slate-200 animate-fadeIn max-w-xl mx-auto w-full">
          <div className="text-center border-b border-slate-100 pb-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center text-2xl mx-auto mb-2">
              ✉️
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {t.otp.title}
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {t.otp.subtitle}
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="self-center text-xs font-bold text-sky-700 hover:underline cursor-pointer"
            >
              🌐 {fillString(t.otp.reportLanguage, { language: findPreset(language)?.native ?? language })}
            </button>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                {t.otp.emailLabel}
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  disabled={otpSent}
                  className="flex-1 text-sm bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-sky-500 font-medium"
                />
                {!otpSent && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={isVerifyingOtp}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-all cursor-pointer whitespace-nowrap"
                  >
                    {isVerifyingOtp ? t.otp.sending : t.otp.send}
                  </button>
                )}
              </div>
            </div>

            {otpSent && (
              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-sky-50/70 border border-sky-200 animate-fadeIn">
                {otpDelivery?.delivered ? (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-start gap-2.5">
                    <span className="text-xl">✉️</span>
                    <div className="flex flex-col gap-0.5">
                      <strong className="text-emerald-950 font-bold">{t.otp.sentTitle}</strong>
                      <p className="text-emerald-800 leading-relaxed">
                        {fillString(t.otp.sentText, { email })}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <span className="text-lg">💡</span>
                      <div>
                        <strong>{t.otp.devTitle}</strong>
                        <p className="mt-0.5 text-amber-800">
                          {fillString(otpDelivery?.smtpConfigured ? t.otp.devFailed : t.otp.devNoSmtp, {
                            code: otpDelivery?.demoCode ?? "",
                          })}
                        </p>
                      </div>
                    </div>
                    {otpDelivery?.demoCode && (
                      <button
                        type="button"
                        onClick={() => setOtpCode(otpDelivery.demoCode!)}
                        className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-xl text-xs whitespace-nowrap cursor-pointer transition-colors shadow-2xs"
                      >
                        {fillString(t.otp.fill, { code: otpDelivery.demoCode })}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-sky-900">
                    {t.otp.codeLabel}
                  </label>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={isVerifyingOtp}
                    className="text-xs text-sky-700 hover:text-sky-900 hover:underline font-bold cursor-pointer"
                  >
                    {t.otp.resend} ↺
                  </button>
                </div>

                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="0000"
                  className="text-center text-2xl font-black tracking-widest bg-white border border-sky-300 rounded-xl py-2.5 focus:outline-sky-500 font-mono shadow-inner"
                />
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                ⚠️ {errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={otpSent ? handleVerifyOtpAndGenerate : handleSendOtp}
              disabled={isVerifyingOtp}
              className="w-full py-4 rounded-2xl font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] transition-all shadow-md shadow-emerald-500/20 cursor-pointer flex items-center justify-center gap-2 text-base"
            >
              <span>{otpSent ? t.otp.verify : `${t.otp.sendAndContinue} ${forward}`}</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 6: Live chat scanner while the AI works (PRD Section 3.1 & 5) */}
      {/* ========================================================================= */}
      {isLoading && (
        <ScanScreen
          messages={scanMessages}
          primarySender={userParticipant}
          done={reportUrl !== null}
          onComplete={() => reportUrl && router.push(reportUrl)}
        />
      )}

      {/* ========================================================================= */}
      {/* EXPORT GUIDE MODAL (PRD Section 3.1) */}
      {/* ========================================================================= */}
      {showGuideModal && (
        <ExportGuideModal
          onClose={() => setShowGuideModal(false)}
          onUpload={() => {
            setShowGuideModal(false);
            fileInputRef.current?.click();
          }}
        />
      )}
    </div>
  );
}
