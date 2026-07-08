import "../styles/globals.scss";
import type { Metadata } from "next";
import Nav from "../components/Nav";
import AppChrome from "../components/AppChrome";
import CommandPalette from "../components/CommandPalette";
import ThemeRoute from "../components/ThemeRoute";
import ThemeBootScript from "../components/ThemeBootScript";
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
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ThemeBootScript />
        <ThemeRoute />
        <SiteEnhancements />
        <Nav />
        <AppChrome>{children}</AppChrome>
        <CommandPalette />
        <KeyboardShortcuts />
        <Analytics />
      </body>
    </html>
  );
}
