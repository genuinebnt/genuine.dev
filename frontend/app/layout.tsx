import "../styles/globals.scss";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import ServiceWorkerRegister from "../components/ServiceWorkerRegister";
import Header from "../components/header/Header";
import { ConfirmProvider } from "@/components/ui/ConfirmDialog";
import AppChrome from "../components/AppChrome";
import Festival from "../components/Festival";
import Footer from "../components/footer/Footer";
import PaletteLauncher from "../components/search/PaletteLauncher";
import FontStylesheet from "../components/FontStylesheet";
import ThemeBootScript from "../components/ThemeBootScript";
import { NONCE_HEADER } from "../lib/contentPolicy";
import { textDirection } from "../lib/direction";
import {
  fetchSiteTheme,
  fetchSiteLayout,
  fetchFontSettings,
  fetchFestivals,
  fetchSiteReading,
  fetchTimeSettings,
  fetchAnalyticsRules,
  fetchPublicNotice,
  fetchSiteFeatures,
  fetchSiteWords,
} from "../lib/siteTheme";
import { featuresOffAttribute } from "../lib/siteFeatures";
import { setWords } from "../lib/words";
import WordsBoot from "../components/WordsBoot";
import { fetchTopics, topicsCss } from "../lib/topic";
import { fetchSiteProfile } from "../lib/siteProfile";
import { findUiFont, findCodeFont, googleFontsQuery } from "../lib/fonts";
import SiteEnhancements from "../components/SiteEnhancements";
import KeyboardShortcuts from "../components/KeyboardShortcuts";
import ToastHost from "../components/ui/ToastHost";
import AnswerDrawer from "../components/ai/AnswerDrawer";
import { AssistantProvider } from "../components/admin/assistant/AssistantProvider";
import OwnerDock from "../components/admin/assistant/OwnerDock";
import RouteFocus from "../components/ui/RouteFocus";
import SiteNoticeBar from "../components/SiteNoticeBar";
import Analytics from "../components/Analytics";
import BrowserColor from "../components/BrowserColor";
import ErrorReporter from "../components/ErrorReporter";
import SpeedRecorder from "../components/speed/SpeedRecorder";
import TimeSettingsBoot from "../components/TimeSettingsBoot";
import { setTimeSettings } from "../lib/dates";
import { SITE_URL } from "../lib/site";
import { titleTemplate } from "../lib/pageTitle";
import { CARD_HEIGHT, CARD_WIDTH, sectionImagePath } from "../lib/socialCard";

const siteUrl = SITE_URL;
const description = "Articles on Rust, systems, and security.";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await fetchSiteProfile();
  const brand = profile.brand;
  // The default share image of every route that doesn't set its own: the site's card.
  const image = { url: sectionImagePath("home", [brand, profile.tagline]), width: CARD_WIDTH, height: CARD_HEIGHT };
  return {
    metadataBase: new URL(siteUrl),
    title: titleTemplate(brand),
    description,
    openGraph: {
      siteName: brand,
      type: "website",
      url: siteUrl,
      title: brand,
      description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: brand, description, images: [image.url] },
    alternates: {
      types: {
        "application/rss+xml": "/feed.xml",
        "application/atom+xml": "/feed.atom",
        "application/feed+json": "/feed.json",
      },
    },
    manifest: "/manifest.webmanifest",
    icons: {
      icon: profile.favicon_url
        ? [{ url: profile.favicon_url }]
        : [
            { url: "/favicon.ico" },
            { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
            { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
      apple: profile.favicon_url ?? "/icons/apple-touch-icon.png",
    },
    // The status bar style is written by BrowserColor (it follows light/dark), not fixed here.
    appleWebApp: { capable: true, title: brand },
  };
}

export const viewport: Viewport = {
  viewportFit: "cover",
};

const SITE_LANGUAGE = "en";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Reading it renders every page per request, which the nonce needs: a page built ahead of time has none on its scripts.
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  // Server-rendered so a visitor's first paint uses the owner's theme, not a default
  // that a client-side effect then swaps out.
  const [siteTheme, layout, topics, fonts, profile, reading, analyticsRules, notice, timeSettings, features, words, festivals] = await Promise.all([
    fetchSiteTheme(),
    fetchSiteLayout(),
    fetchTopics(),
    fetchFontSettings(),
    fetchSiteProfile(),
    fetchSiteReading(),
    fetchAnalyticsRules(),
    fetchPublicNotice(),
    fetchTimeSettings(),
    fetchSiteFeatures(),
    fetchSiteWords(),
    fetchFestivals(),
  ]);
  // The server copy too: server components format dates with the same module.
  setTimeSettings(timeSettings);
  setWords(words);
  // Only the two fonts actually in play ever load on the public site — the
  // admin settings page loads the full catalog separately, for live preview.
  const fontsQuery = googleFontsQuery([findUiFont(fonts.ui_font), findCodeFont(fonts.code_font)]);
  return (
    <html lang={SITE_LANGUAGE} dir={textDirection(SITE_LANGUAGE)} data-scroll-behavior="smooth" data-features-off={featuresOffAttribute(features)} data-festival-still={festivals.animation ? undefined : ""} suppressHydrationWarning>
      <head>
        <ThemeBootScript
          siteTheme={siteTheme}
          fonts={fonts}
          layout={layout}
          reading={reading}
          festivals={festivals}
          nonce={nonce}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {fontsQuery && <FontStylesheet href={`https://fonts.googleapis.com/css2?${fontsQuery}&display=swap`} nonce={nonce} />}
        {/* Topic colours as `--t-<key>`, so server-rendered markup is coloured on first paint. */}
        <style dangerouslySetInnerHTML={{ __html: topicsCss(topics) }} />
      </head>
      <body>
        <TimeSettingsBoot settings={timeSettings} />
        <WordsBoot words={words} />
        <SiteEnhancements />
        <ConfirmProvider>
          <AssistantProvider>
            <AppChrome
              header={<Header />}
              notice={<SiteNoticeBar notice={notice} />}
              footer={<Footer profile={profile} topics={topics} features={features} />}
              dock={<OwnerDock />}
            >
              {children}
            </AppChrome>
          </AssistantProvider>
          <PaletteLauncher />
        </ConfirmProvider>
        <ToastHost />
        <AnswerDrawer />
        <Festival settings={festivals} />
        <RouteFocus />
        <KeyboardShortcuts readerShortcuts={reading.reader_shortcuts} />
        <Analytics skipOwnerVisits={analyticsRules.skip_owner_visits} />
        <BrowserColor />
        <ErrorReporter />
        <ServiceWorkerRegister />
        <SpeedRecorder />
      </body>
    </html>
  );
}
