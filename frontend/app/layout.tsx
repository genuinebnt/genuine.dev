import "../styles/globals.scss";
import type { Metadata, Viewport } from "next";
import ServiceWorkerRegister from "../components/ServiceWorkerRegister";
import Header from "../components/header/Header";
import AppChrome from "../components/AppChrome";
import Footer from "../components/footer/Footer";
import SearchPalette from "../components/search/SearchPalette";
import ThemeRoute from "../components/ThemeRoute";
import ThemeBootScript from "../components/ThemeBootScript";
import {
  fetchSiteTheme,
  fetchCustomThemes,
  fetchFontSettings,
} from "../lib/siteTheme";
import { fetchTopics, topicsCss } from "../lib/topic";
import { fetchSiteProfile } from "../lib/siteProfile";
import { customThemesCss } from "../lib/customTheme";
import { findUiFont, findCodeFont, googleFontsQuery } from "../lib/fonts";
import SiteEnhancements from "../components/SiteEnhancements";
import KeyboardShortcuts from "../components/KeyboardShortcuts";
import Analytics from "../components/Analytics";
import { SITE_URL } from "../lib/site";

const siteUrl = SITE_URL;
const description = "Writing on Rust, systems, and security.";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await fetchSiteProfile();
  const brand = profile.brand;
  return {
    metadataBase: new URL(siteUrl),
    title: { default: brand, template: `%s · ${brand}` },
    description,
    openGraph: {
      siteName: brand,
      type: "website",
      url: siteUrl,
      title: brand,
      description,
      ...(profile.logo_url ? { images: [{ url: profile.logo_url }] } : {}),
    },
    twitter: { card: "summary", title: brand, description },
    alternates: {
      types: {
        "application/rss+xml": "/feed.xml",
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
    appleWebApp: { capable: true, title: brand, statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d0f12" },
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
  ],
};

/** Two letters for the header avatar, from the site's brand ("genuine.dev" → "gd"). */
function initialsOf(brand: string): string {
  const words = brand.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "").slice(0, 2)).toLowerCase();
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-rendered so a visitor's first paint uses the owner's theme, not a default
  // that a client-side effect then swaps out.
  const [siteTheme, customThemes, topics, fonts, profile] = await Promise.all([
    fetchSiteTheme(),
    fetchCustomThemes(),
    fetchTopics(),
    fetchFontSettings(),
    fetchSiteProfile(),
  ]);
  // Only the two fonts actually in play ever load on the public site — the
  // admin settings page loads the full catalog separately, for live preview.
  const fontsQuery = googleFontsQuery([findUiFont(fonts.ui_font), findCodeFont(fonts.code_font)]);
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <ThemeBootScript
          siteTheme={siteTheme}
          customSlugs={customThemes.map((c) => c.slug)}
          fonts={fonts}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        {fontsQuery && (
          <link href={`https://fonts.googleapis.com/css2?${fontsQuery}&display=swap`} rel="stylesheet" />
        )}
        {/* Custom-theme variables, in the head so a custom theme applies before paint —
            just like a built-in `[data-theme]` rule, but generated from DB palettes. */}
        {/* Topic colours as `--t-<key>`, so server-rendered markup is coloured on first paint. */}
        <style dangerouslySetInnerHTML={{ __html: topicsCss(topics) }} />
        {customThemes.length > 0 && (
          <style dangerouslySetInnerHTML={{ __html: customThemesCss(customThemes) }} />
        )}
      </head>
      <body>
        <ThemeRoute />
        <SiteEnhancements />
        <AppChrome
          header={<Header initials={initialsOf(profile.brand)} />}
          footer={<Footer profile={profile} />}
        >
          {children}
        </AppChrome>
        <SearchPalette />
        <KeyboardShortcuts />
        <Analytics />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
