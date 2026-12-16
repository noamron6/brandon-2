import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import SummaryClient from "./SummaryClient";
import { ReportLoading } from "../../SiteChrome";
import { getAppStrings } from "@/lib/appStrings";
import { getSummaryTeaser, getTranslation } from "@/lib/db";
import { DEFAULT_LANGUAGE, findPreset, normalizeLanguage } from "@/lib/languages";
import { buildShareTitle, getUiStrings } from "@/lib/reportStrings";
import { SHARE_IMAGE } from "@/lib/share";

/** Absolute origin for og:image. A localhost env value is ignored in favor of the request host. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured && !configured.includes("localhost")) return configured;

  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  // Teaser query only: premium text must never reach the meta tags
  const teaser = getSummaryTeaser(id);
  if (!teaser) return { robots: { index: false } };

  // A shared ?lang= link previews in that language when the translation exists
  const { lang } = await searchParams;
  const requested = lang ? normalizeLanguage(lang) : null;
  const translation = requested ? getTranslation(id, requested) : null;

  let names: string[] = [];
  let headline = teaser.title;
  let strings = getUiStrings(DEFAULT_LANGUAGE);
  let locale = "he_IL";
  let siteName = getAppStrings(DEFAULT_LANGUAGE).header.brand;
  try {
    const stored = JSON.parse(translation?.free_text || teaser.free_text);
    const language = stored.language || DEFAULT_LANGUAGE;
    names = stored.stats?.participants?.map((p: { name: string }) => p.name) || [];
    headline = stored.title || headline;
    strings = getUiStrings(language, stored.ui);
    siteName = getAppStrings(language).header.brand;
    locale = (findPreset(language)?.locale || stored.ui?.locale || "en-GB").replace("-", "_");
  } catch {
    // Old records hold plain text: fall back to the headline
  }
  const title = buildShareTitle(names, headline, strings);
  const description = strings.shareDescription;
  const origin = await siteOrigin();

  return {
    metadataBase: new URL(origin),
    title,
    description,
    // Private chats: reachable by link, kept out of search engines
    robots: { index: false },
    openGraph: {
      type: "article",
      locale,
      siteName,
      url: `/summary/${id}`,
      title,
      description,
      images: [SHARE_IMAGE],
    },
    twitter: { card: "summary", title, description, images: [SHARE_IMAGE.url] },
  };
}

export default async function SummaryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense fallback={<ReportLoading />}>
      <SummaryClient id={id} />
    </Suspense>
  );
}
