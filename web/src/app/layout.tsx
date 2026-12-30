import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { ToTop } from "@/components/to-top";
import { DESCRIPTION, SITE_NAME, SITE_URL, TAGLINE } from "@/lib/site";
import { GROUND, THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

const geist = localFont({ src: "../fonts/geist.woff2", variable: "--font-geist", weight: "100 900", display: "swap" });
// One word of the headline is set in it.
const serif = localFont({ src: "../fonts/instrument-serif-italic.woff2", variable: "--font-instrument", weight: "400", style: "italic", display: "swap", adjustFontFallback: "Times New Roman" });
const geistMono = localFont({ src: "../fonts/geist-mono.woff2", variable: "--font-geist-mono", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // The canonical address is each page's own (pageMeta); one set here would also be the 404 page's.
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${serif.variable}`} suppressHydrationWarning>
      {/* Not in the viewport export: Next writes that again on every page, over the visitor's theme. */}
      <head><meta name="theme-color" content={GROUND.light} suppressHydrationWarning /></head>
      <body className="flex min-h-dvh flex-col">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-sm focus:text-ground">Skip to content</a>
        <Header />
        <main id="main" className="grow">{children}</main>
        <Footer />
        <ToTop />
      </body>
    </html>
  );
}
