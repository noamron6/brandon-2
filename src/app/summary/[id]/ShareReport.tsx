"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { SHARE_IMAGE } from "@/lib/share";
import { useReportI18n } from "./ReportI18n";

/** Clipboard API needs HTTPS or localhost, so fall back to execCommand elsewhere. */
async function copyText(text: string, container: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The textarea must live inside the modal dialog, anything outside it is inert
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    container.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

const ShareIcon = ({ className }: { className: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
);

export default function ShareReport({ id, title, language }: { id: string; title: string; language: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useReportI18n();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="print:hidden w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white border-2 border-slate-900 text-slate-900 font-bold text-sm sm:text-base hover:bg-slate-50 active:scale-[0.99] transition-all cursor-pointer"
      >
        <ShareIcon className="w-5 h-5" />
        {t.shareReport}
      </button>
      {open && <ShareSheet id={id} title={title} language={language} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareSheet({
  id,
  title,
  language,
  onClose,
}: {
  id: string;
  title: string;
  language: string;
  onClose: () => void;
}) {
  const { t, dir } = useReportI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  // Built from id and language only: the address bar may carry ?token= or ?session_id=
  const url = `${window.location.origin}/summary/${id}?lang=${encodeURIComponent(language)}`;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  const handleCopy = async () => {
    const ok = ref.current ? await copyText(url, ref.current) : false;
    setStatus(ok ? "copied" : "failed");
  };

  const handleOtherApps = async () => {
    if (!navigator.share) return handleCopy();
    try {
      await navigator.share({ title, text: t.shareMessage, url });
    } catch (err) {
      // AbortError: the user closed the native sheet on purpose
      if ((err as Error).name !== "AbortError") await handleCopy();
    }
  };

  const secondaryClass =
    "flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] transition-all text-sm font-bold text-slate-800 cursor-pointer";

  return (
    <dialog
      ref={ref}
      dir={dir}
      aria-labelledby="share-sheet-title"
      onClose={onClose}
      // A click whose target is the dialog itself landed on the backdrop
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="share-sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/60"
    >
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-200" />

        {/* RTL: the first child sits on the right, so the X lands top-left */}
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-sheet-title" className="text-xl font-black text-slate-900">
            {t.shareLink}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={t.close}
            className="w-9 h-9 shrink-0 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Link preview: text on the right, thumbnail on the left */}
        <div className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm text-slate-900 leading-snug line-clamp-2">{title}</p>
            <p className="text-xs text-slate-500 truncate mt-1">
              <bdi>{window.location.host}</bdi>
            </p>
          </div>
          <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-white">
            <Image src={SHARE_IMAGE.url} alt="JOHN" fill sizes="64px" className="object-cover" />
          </div>
        </div>

        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${t.shareMessage}\n${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2.5 w-full py-4 rounded-2xl bg-[#25D366] border-2 border-slate-900 shadow-[0_4px_0_0_#0f172a] active:translate-y-1 active:shadow-none transition-all text-slate-900 font-black text-base"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
            <path d="M12.04 2a9.9 9.9 0 0 0-8.5 15L2 22l5.13-1.5A9.95 9.95 0 1 0 12.04 2Zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.04.89.91-2.96-.2-.31a8.2 8.2 0 1 1 6.82 3.71Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.16-.29.18-.53.06-.25-.12-1.04-.38-1.98-1.22a7.4 7.4 0 0 1-1.37-1.7c-.14-.25-.02-.38.1-.5.12-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.3-.02-.43-.06-.12-.55-1.34-.76-1.83-.2-.48-.4-.41-.55-.42h-.47c-.17 0-.43.06-.66.31-.22.25-.86.84-.86 2.05s.88 2.38 1 2.54c.13.17 1.74 2.66 4.21 3.73.59.25 1.05.4 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.46-.6 1.67-1.18.2-.58.2-1.07.14-1.18-.06-.1-.22-.16-.47-.29Z" />
          </svg>
          {t.sendWhatsApp}
        </a>

        <div className="grid grid-cols-2 gap-3 mt-1">
          <button type="button" onClick={handleCopy} className={secondaryClass}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span aria-live="polite" className={status === "copied" ? "text-emerald-600" : ""}>
              {status === "copied" ? t.linkCopied : t.copyLink}
            </span>
          </button>
          <button type="button" onClick={handleOtherApps} className={secondaryClass}>
            <span className="text-2xl leading-6 tracking-widest" aria-hidden="true">
              •••
            </span>
            {t.otherApps}
          </button>
        </div>

        {status === "failed" && (
          <p role="alert" className="text-xs text-rose-600">
            {t.copyFailed}{" "}
            <span dir="ltr" className="select-all break-all font-mono">{url}</span>
          </p>
        )}
      </div>
    </dialog>
  );
}
