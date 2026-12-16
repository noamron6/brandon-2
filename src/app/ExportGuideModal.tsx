"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { uiLanguage } from "@/lib/appStrings";
import { GUIDE_STRINGS } from "@/lib/guideStrings";
import { fillString } from "@/lib/reportStrings";
import { useAppI18n } from "./AppI18n";

type Platform = "ios" | "android";

const STEP_MS = 2500;
const PHONE_W = 270;
const PHONE_H = 540;

const TOTAL = 6;

/** Guide text in the site language, plus its direction for arrows. */
function useGuide() {
  const { language, dir } = useAppI18n();
  return { ...GUIDE_STRINGS[uiLanguage(language)], rtl: dir === "rtl" };
}

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, but a Mac has no touch points.
  const isIPad = ua.includes("Macintosh") && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(ua) || isIPad ? "ios" : "android";
}

/* ---------------------------------- Building blocks ---------------------------------- */

/** The one thing to tap: lifted above the dim layer, with a pulsing ring over it. */
function Spotlight({
  children,
  onTap,
  className = "",
  ring = "end-6",
}: {
  children: React.ReactNode;
  onTap: () => void;
  className?: string;
  ring?: string;
}) {
  return (
    <button
      type="button"
      onClick={onTap}
      className={`relative z-20 block text-start bg-white text-slate-900 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white scale-[1.03] cursor-pointer ${className}`}
    >
      {children}
      <span className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-9 h-9 ${ring}`}>
        <span className="absolute inset-0 rounded-full border-[3px] border-emerald-500 motion-safe:animate-ping" />
        <span className="absolute inset-1 rounded-full border-2 border-emerald-500 bg-emerald-400/25" />
      </span>
    </button>
  );
}

function Screen({ children, className = "bg-white" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`absolute inset-0 flex flex-col ${className}`}>
      {children}
      <div className="absolute inset-0 z-10 bg-slate-900/45 pointer-events-none" />
    </div>
  );
}

function Avatar({ emoji, color, size = "w-10 h-10 text-lg" }: { emoji: string; color: string; size?: string }) {
  return (
    <span className={`shrink-0 rounded-full flex items-center justify-center ${color} ${size}`}>{emoji}</span>
  );
}

/* -------------------------------------- Screens -------------------------------------- */

const OTHER_AVATARS = [
  { emoji: "😎", color: "bg-sky-100" },
  { emoji: "👩", color: "bg-rose-100" },
  { emoji: "🏢", color: "bg-slate-200" },
  { emoji: "🌸", color: "bg-violet-100" },
  { emoji: "⚽", color: "bg-emerald-100" },
];

function ChatRow({ name, last, emoji, color, time }: { name: string; last: string; time: string; emoji: string; color: string }) {
  return (
    <span className="flex items-center gap-2.5 px-3 py-2">
      <Avatar emoji={emoji} color={color} />
      <span className="flex-1 min-w-0">
        <span className="flex justify-between gap-2">
          <span className="font-bold text-[13px] truncate">{name}</span>
          <span className="text-[10px] text-slate-400">{time}</span>
        </span>
        <span className="block text-[11px] text-slate-500 truncate">{last}</span>
      </span>
    </span>
  );
}

function ChatList({ platform, next }: { platform: Platform; next: () => void }) {
  const g = useGuide();
  const chats = g.otherChats.map((chat, i) => ({ ...chat, ...OTHER_AVATARS[i] }));
  return (
    <Screen>
      {platform === "ios" ? (
        <div className="px-3 pt-1 pb-2">
          <div className="text-2xl font-extrabold">{g.chats}</div>
          <div className="mt-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-400">🔍 {g.search}</div>
        </div>
      ) : (
        <div className="bg-[#075e54] text-white px-3 py-2.5 flex justify-between items-center">
          <span className="font-bold text-base">WhatsApp</span>
          <span className="font-bold">⋮</span>
        </div>
      )}
      <ChatRow {...chats[0]} />
      <Spotlight onTap={next} className="mx-1" ring="start-3.5">
        <ChatRow name={g.group} last={g.groupLast} emoji="🍻" color="bg-amber-100" time="22:03" />
      </Spotlight>
      {chats.slice(1).map((chat) => (
        <ChatRow key={chat.name} {...chat} />
      ))}
    </Screen>
  );
}

function ChatBackground() {
  const g = useGuide();
  return (
    <div className="flex-1 bg-[#efe7dd] p-2.5 flex flex-col justify-end gap-1.5 text-[11px]">
      <div className="self-start max-w-[75%] rounded-lg bg-white px-2.5 py-1.5">
        <b className="block text-[10px] text-rose-500">{g.friendA}</b>{g.bubbleA}
      </div>
      <div className="self-end max-w-[75%] rounded-lg bg-[#dcf8c6] px-2.5 py-1.5">{g.bubbleMine}</div>
      <div className="self-start max-w-[75%] rounded-lg bg-white px-2.5 py-1.5">
        <b className="block text-[10px] text-sky-600">{g.friendB}</b>{g.bubbleB}
      </div>
      <div className="mt-1 rounded-full bg-white px-3 py-1.5 text-slate-400">{g.message}</div>
    </div>
  );
}

function GroupTitle() {
  const g = useGuide();
  return (
    <span className="flex items-center gap-2 min-w-0">
      <Avatar emoji="🍻" color="bg-amber-100" size="w-8 h-8 text-sm" />
      <span className="min-w-0">
        <span className="block font-bold text-[12px] truncate">{g.group}</span>
        <span className="block text-[9px] opacity-60 truncate">{g.members}</span>
      </span>
    </span>
  );
}

function ChatScreen({ platform, next }: { platform: Platform; next: () => void }) {
  const g = useGuide();
  return (
    <Screen>
      {platform === "ios" ? (
        <div className="bg-slate-50 border-b border-slate-200 px-2 py-1.5 flex items-center gap-1">
          <span className="text-sky-600 text-xl px-1">{g.rtl ? "›" : "‹"}</span>
          <Spotlight onTap={next} className="flex-1 min-w-0 px-2 py-1" ring="end-0">
            <GroupTitle />
          </Spotlight>
          <span className="text-sm">📞</span>
        </div>
      ) : (
        <div className="bg-[#075e54] text-white px-2 py-1.5 flex items-center gap-1.5">
          <span className="text-lg">{g.rtl ? "→" : "←"}</span>
          <span className="flex-1 min-w-0">
            <GroupTitle />
          </span>
          <Spotlight onTap={next} className="w-9 h-9 text-center text-xl font-extrabold" ring="end-0">
            ⋮
          </Spotlight>
        </div>
      )}
      <ChatBackground />
    </Screen>
  );
}

function MenuRow({ label, icon }: { label: string; icon?: string }) {
  return (
    <span className="flex items-center justify-between px-3 py-2 text-[12px]">
      <span>{label}</span>
      {icon && <span>{icon}</span>}
    </span>
  );
}

function ExportEntry({ platform, next }: { platform: Platform; next: () => void }) {
  const g = useGuide();
  if (platform === "android") {
    return (
      <Screen>
        <div className="bg-[#075e54] text-white px-2 py-1.5">
          <GroupTitle />
        </div>
        <ChatBackground />
        <div className="absolute top-2 end-2 w-44 rounded-lg bg-white shadow-xl py-1">
          <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400">{g.rtl ? "‹" : "›"} {g.more}</div>
          <MenuRow label={g.report} />
          <MenuRow label={g.block} />
          <MenuRow label={g.clearChat} />
          <Spotlight onTap={next} className="w-full font-bold">
            <MenuRow label={g.exportChat} />
          </Spotlight>
          <MenuRow label={g.addShortcut} />
        </div>
      </Screen>
    );
  }

  return (
    <Screen className="bg-slate-100">
      <div className="bg-white px-3 py-1.5 text-[12px] font-bold text-center border-b border-slate-200">
        <span className="float-start text-sky-600">{g.rtl ? "›" : "‹"}</span>{g.groupInfo}
      </div>
      <div className="bg-white flex flex-col items-center gap-1 py-3">
        <Avatar emoji="🍻" color="bg-amber-100" size="w-16 h-16 text-3xl" />
        <div className="font-bold text-sm">{g.group}</div>
        <div className="text-[10px] text-slate-400">{g.groupMeta}</div>
      </div>
      <div className="mt-2 bg-white divide-y divide-slate-100">
        <MenuRow label={g.mediaLinks} icon="🖼️" />
        <MenuRow label={g.starred} icon="⭐" />
        <MenuRow label={g.mute} icon="🔔" />
      </div>
      <div className="text-center text-[10px] text-slate-400 py-1.5 motion-safe:animate-bounce">⌄ {g.scrollDown} ⌄</div>
      <div className="bg-white">
        <Spotlight onTap={next} className="w-full font-bold text-sky-700">
          <MenuRow label={g.exportChat} icon="📤" />
        </Spotlight>
        <MenuRow label={g.clearChat} />
        <div className="text-rose-500">
          <MenuRow label={g.exitGroup} />
        </div>
      </div>
    </Screen>
  );
}

function MediaDialog({ platform, next }: { platform: Platform; next: () => void }) {
  const g = useGuide();
  const ios = platform === "ios";
  return (
    <Screen>
      <ChatBackground />
      <div
        className={`absolute bg-white text-center shadow-xl ${
          ios ? "bottom-3 inset-x-3 rounded-2xl p-2" : "top-1/3 inset-x-4 rounded-md p-3"
        }`}
      >
        <div className="text-[11px] text-slate-500 px-2 py-2">{g.attachQuestion}</div>
        <Spotlight onTap={next} className="w-full px-11 py-2.5 !text-center" ring="end-1">
          <span className="block font-extrabold text-[14px] text-sky-700">{g.withoutMedia}</span>
          <span className="block text-[10px] font-medium text-emerald-700">⚡ {g.smallFile}</span>
        </Spotlight>
        <div className="py-2.5 text-[12px] text-sky-600">{ios ? g.attachMedia : g.includeMedia}</div>
        <div className="py-1.5 text-[12px] font-bold text-slate-400">{g.cancel}</div>
      </div>
    </Screen>
  );
}

/** Two taps in one step: pick the target in the share sheet, then confirm with "שמור". */
function SaveFlow({ platform, next }: { platform: Platform; next: () => void }) {
  const g = useGuide();
  const ios = platform === "ios";
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setConfirming((value) => !value), STEP_MS / 2);
    return () => clearInterval(timer);
  }, []);

  if (confirming) {
    return (
      <Screen className="bg-slate-50">
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-white">
          <span className="text-[12px] text-sky-600">{g.cancel}</span>
          <span className="text-[12px] font-bold">{ios ? g.saveToFiles : g.saveToDrive}</span>
          <span className="w-8" />
        </div>
        <div className="p-3 flex flex-col gap-2 text-[12px]">
          <div className="rounded-lg bg-white border border-slate-200 p-3">
            📄 {ios ? g.fileIos : g.fileAndroid}
          </div>
          <div className="text-[10px] text-slate-400">{g.savedIn}</div>
          <div className="rounded-lg bg-white border border-slate-200 p-3">📁 {ios ? g.downloads : g.myDrive}</div>
        </div>
        <div className="mt-auto p-3">
          <Spotlight onTap={next} className="w-full py-2.5 !text-center font-extrabold text-sky-700 text-sm">
            {g.save}
          </Spotlight>
        </div>
      </Screen>
    );
  }

  const apps = [
    { label: "WhatsApp", emoji: "💬", color: "bg-emerald-100" },
    { label: "Gmail", emoji: "✉️", color: "bg-rose-100" },
    { label: g.messagesApp, emoji: "💭", color: "bg-sky-100" },
  ];

  return (
    <Screen>
      <ChatBackground />
      <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-slate-100 p-2.5 flex flex-col gap-2 shadow-xl">
        <div className="mx-auto w-8 h-1 rounded-full bg-slate-300" />
        <div className="text-[11px] font-bold text-center">{g.shareFile}</div>
        <div className="flex justify-around items-start text-[9px] text-center">
          {apps.map((app) => (
            <span key={app.label} className="flex flex-col items-center gap-1 p-1">
              <Avatar emoji={app.emoji} color={app.color} />
              {app.label}
            </span>
          ))}
          {!ios && (
            <Spotlight onTap={() => setConfirming(true)} className="p-1 !text-center" ring="left-1/2 -translate-x-1/2">
              <span className="flex flex-col items-center gap-1 font-bold">
                <Avatar emoji="🔺" color="bg-amber-100" />
                Drive
              </span>
            </Spotlight>
          )}
        </div>
        <div className="rounded-xl bg-white divide-y divide-slate-100">
          <MenuRow label={g.copy} icon="📋" />
          {ios ? (
            <Spotlight onTap={() => setConfirming(true)} className="w-full font-bold">
              <MenuRow label={g.saveToFiles} icon="📁" />
            </Spotlight>
          ) : (
            <MenuRow label="Quick Share" icon="🔄" />
          )}
          <MenuRow label={g.print} icon="🖨️" />
        </div>
      </div>
    </Screen>
  );
}

function UploadScreen({ platform, onUpload }: { platform: Platform; onUpload: () => void }) {
  const g = useGuide();
  return (
    <Screen className="bg-slate-50">
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2">
        <span className="relative w-8 h-8 rounded-full overflow-hidden border-2 border-sky-600">
          <Image src="/john.jpg" alt="" fill sizes="32px" className="object-cover" />
        </span>
        <span className="font-extrabold text-[13px]">{g.detective} 🔍</span>
      </div>
      <div className="flex flex-col items-center text-center gap-3 px-4 pt-8">
        <span className="relative w-20 h-20 rounded-full overflow-hidden border-4 border-sky-600 bg-white">
          <Image src="/john.jpg" alt="JOHN Detective" fill sizes="80px" className="object-cover" />
        </span>
        <div className="font-extrabold text-lg leading-tight">{g.evidence}</div>
        <div className="text-[11px] text-slate-500">{g.notStored}</div>
        <Spotlight onTap={onUpload} className="w-full mt-3 py-4 !text-center !bg-sky-600 !text-white" ring="end-3">
          <span className="block font-extrabold text-[13px]">📂 {g.upload}</span>
          <span className="block text-[10px] opacity-80">{platform === "ios" ? g.zipOrTxt : g.txtOrZip}</span>
        </Spotlight>
      </div>
    </Screen>
  );
}

/* --------------------------------------- Modal --------------------------------------- */

export default function ExportGuideModal({ onClose, onUpload }: { onClose: () => void; onUpload: () => void }) {
  const g = useGuide();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Only ever mounted after a click, so navigator is available.
  const [platform, setPlatform] = useState<Platform>(detectPlatform);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Fit the fixed-size phone into whatever height is left, so nothing ever scrolls.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => {
      if (stage.clientHeight > 0) {
        setScale(Math.min(stage.clientWidth / PHONE_W, stage.clientHeight / PHONE_H, 1.15));
      }
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step < TOTAL - 1) setStep(step + 1);
      else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step]);

  const goTo = (target: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(TOTAL - 1, target)));
  };
  const next = () => goTo(step + 1);

  const togglePlay = () => {
    if (!playing && step === TOTAL - 1) setStep(0);
    setPlaying(!playing);
  };

  const screens = [
    <ChatList key="list" platform={platform} next={next} />,
    <ChatScreen key="chat" platform={platform} next={next} />,
    <ExportEntry key="export" platform={platform} next={next} />,
    <MediaDialog key="media" platform={platform} next={next} />,
    <SaveFlow key="save" platform={platform} next={next} />,
    <UploadScreen key="upload" platform={platform} onUpload={onUpload} />,
  ];

  const control =
    "rounded-full flex items-center justify-center cursor-pointer transition-all active:scale-95 disabled:opacity-30 disabled:cursor-default";

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={g.dialog}
      className="share-sheet m-0 w-full max-w-none h-[100dvh] max-h-none bg-white text-slate-900 sm:m-auto sm:w-[430px] sm:h-[min(880px,94dvh)] sm:rounded-3xl sm:shadow-2xl backdrop:bg-slate-900/60 overflow-hidden open:flex flex-col"
    >
      <div className="relative shrink-0 px-12 pt-3 pb-2 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label={g.close}
          className="absolute top-3 end-3 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-600 cursor-pointer"
        >
          ✕
        </button>
        <h3 className="text-base font-extrabold leading-9">{g.title}</h3>
        <div role="group" aria-label={g.phoneType} className="flex bg-slate-100 rounded-full p-1 text-xs font-bold">
          {(["ios", "android"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={platform === option}
              onClick={() => {
                setPlatform(option);
                setStep(0);
              }}
              className={`px-5 py-1.5 rounded-full cursor-pointer transition-all ${
                platform === option ? "bg-slate-900 text-white shadow" : "text-slate-500"
              }`}
            >
              {option === "ios" ? "iPhone" : "Android"}
            </button>
          ))}
        </div>
      </div>

      <div ref={stageRef} className="flex-1 min-h-0 relative mx-4">
        <div
          className="absolute top-1/2 left-1/2 rounded-[42px] bg-slate-900 p-2 shadow-xl"
          style={{ width: PHONE_W, height: PHONE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <div className="h-full rounded-[34px] overflow-hidden bg-white flex flex-col">
            <div dir="ltr" className="relative shrink-0 h-7 px-5 flex items-center justify-between text-[10px] font-bold">
              <span>9:41</span>
              <span
                className={`absolute left-1/2 -translate-x-1/2 bg-slate-900 rounded-full ${
                  platform === "ios" ? "top-1.5 w-16 h-4" : "top-2 w-3 h-3"
                }`}
              />
              <span>📶 🔋</span>
            </div>
            <div key={`${platform}-${step}`} className="relative flex-1 min-h-0">
              {screens[step]}
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 px-5 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
        {/* Playback stays left-to-right, like any media player */}
        <div dir="ltr" className="w-full flex gap-1.5">
          {g.captions[platform].map((caption, i) => (
            <button
              key={caption}
              type="button"
              onClick={() => goTo(i)}
              aria-label={fillString(g.stepShort, { n: i + 1 })}
              className="flex-1 py-1.5 cursor-pointer"
            >
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-emerald-500" : "bg-slate-200"}`} />
            </button>
          ))}
        </div>

        <div dir="ltr" className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => goTo(step - 1)}
            disabled={step === 0}
            aria-label={g.previous}
            className={`${control} w-11 h-11 bg-slate-100 text-xl font-bold`}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? g.pause : g.play}
            className={`${control} w-14 h-14 bg-sky-600 text-white shadow-lg shadow-sky-500/30`}
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden>
              {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
            </svg>
          </button>
          <button
            type="button"
            onClick={next}
            disabled={step === TOTAL - 1}
            aria-label={g.next}
            className={`${control} w-11 h-11 bg-slate-100 text-xl font-bold`}
          >
            ›
          </button>
        </div>

        <div aria-live="polite" className="text-center">
          <div className="text-[11px] text-slate-400 font-bold">
            {fillString(g.step, { n: step + 1, total: TOTAL })}
          </div>
          <div className="text-sm font-extrabold leading-snug">{g.captions[platform][step]}</div>
        </div>
      </div>
    </dialog>
  );
}
