import type { Metadata } from "next";
import { Rubik } from "next/font/google";
import { cookies } from "next/headers";
import { getAppStrings, LANGUAGE_COOKIE, siteDirection, uiLanguage } from "@/lib/appStrings";
import { DEFAULT_LANGUAGE, normalizeLanguage } from "@/lib/languages";
import { AppI18nProvider } from "./AppI18n";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import "./globals.css";

const rubik = Rubik({
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-rubik",
});

async function siteLanguage(): Promise<string> {
  const saved = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return (saved && normalizeLanguage(saved)) || DEFAULT_LANGUAGE;
}

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = getAppStrings(await siteLanguage()).meta;
  return { title, description };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = await siteLanguage();

  return (
    <html lang={uiLanguage(language)} dir={siteDirection(language)} className={rubik.variable}>
      <body className="font-rubik min-h-screen flex flex-col bg-[#f8fafc] text-slate-800 selection:bg-sky-200 selection:text-sky-900">
        {/* Soft, warm, playful ambient background blobs */}
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-sky-200/50 rounded-full blur-3xl" />
          <div className="absolute top-1/4 -left-32 w-96 h-96 bg-amber-100/60 rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-emerald-100/50 rounded-full blur-3xl" />
        </div>

        <AppI18nProvider initialLanguage={language}>
          <SiteHeader />

          {/* Main Content */}
          <main className="relative z-10 flex-1 flex flex-col">{children}</main>

          <SiteFooter />
        </AppI18nProvider>
      </body>
    </html>
  );
}
