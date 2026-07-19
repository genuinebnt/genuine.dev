import "../styles/globals.scss";
import type { Metadata, Viewport } from "next";
import ServiceWorkerRegister from "../components/ServiceWorkerRegister";
import Nav from "../components/Nav";
import AppChrome from "../components/AppChrome";
import CommandPalette from "../components/CommandPalette";
import ThemeRoute from "../components/ThemeRoute";
import ThemeBootScript from "../components/ThemeBootScript";
import { fetchSiteTheme, fetchCustomThemes, fetchTopicColors, topicColorMap } from "../lib/siteTheme";
import { customThemesCss } from "../lib/customTheme";
import SiteEnhancements from "../components/SiteEnhancements";
import KeyboardShortcuts from "../components/KeyboardShortcuts";
import Analytics from "../components/Analytics";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://genuine.dev";
const description = "Writing on Rust, systems, and security.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "genuine.dev", template: "%s · genuine.dev" },
  description,
  openGraph: {
    siteName: "genuine.dev",
    type: "website",
    url: siteUrl,
    title: "genuine.dev",
    description,
  },
  twitter: { card: "summary", title: "genuine.dev", description },
  alternates: {
    types: {
      "application/rss+xml": "/feed.xml",
      "application/feed+json": "/feed.json",
    },
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "genuine.dev", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d0f12" },
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-rendered so a visitor's first paint uses the owner's theme, not a default
  // that a client-side effect then swaps out.
  const [siteTheme, customThemes, topicColorList] = await Promise.all([
    fetchSiteTheme(),
    fetchCustomThemes(),
    fetchTopicColors(),
  ]);
  const topicColors = topicColorMap(topicColorList);
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <ThemeBootScript
          siteTheme={siteTheme}
          customSlugs={customThemes.map((c) => c.slug)}
          topicColors={topicColors}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
        {/* Custom-theme variables, in the head so a custom theme applies before paint —
            just like a built-in `[data-theme]` rule, but generated from DB palettes. */}
        {customThemes.length > 0 && (
          <style dangerouslySetInnerHTML={{ __html: customThemesCss(customThemes) }} />
        )}
      </head>
      <body>
        <ThemeRoute />
        <SiteEnhancements />
        <Nav />
        <AppChrome>{children}</AppChrome>
        <CommandPalette />
        <KeyboardShortcuts />
        <Analytics />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
