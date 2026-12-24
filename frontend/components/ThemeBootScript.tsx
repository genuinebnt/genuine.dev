"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";
import { DEFAULT_FESTIVALS, festivalBootScript, today, type FestivalSettings } from "../lib/festivals";
import { themeBootScript, type SiteTheme } from "../lib/theme";
import { themeFrameScript } from "../lib/themeFrame";
import { DEFAULT_FONT_SETTINGS, type FontSettings } from "../lib/fonts";
import { DEFAULT_SITE_LAYOUT, type SiteLayout } from "../lib/siteLayout";
import { DEFAULT_SITE_READING, type SiteReading } from "../lib/siteReading";

/**
 * Blocking theme boot — must run before first paint (no flash). Injected via
 * `useServerInsertedHTML`, not a plain JSX `<script>`: React 19 warns ("scripts
 * inside React components are never executed when rendering on the client")
 * on any literal `<script>` element in the render tree, even one that's only
 * ever SSR'd and never re-rendered client-side — a known false positive that
 * also hits `next-themes` and similar anti-flash scripts. `useServerInsertedHTML`
 * writes straight into the HTML stream outside React's normal reconciliation,
 * so it's exempt from that warning while still landing in the same spot
 * (`<head>`, before `<body>`) — not `next/script`: `beforeInteractive` only
 * guarantees "before hydration," not "before first paint" — it queues the
 * script source for Next's client runtime to eval once JS loads, which is too
 * late and produces a dark/light flash. A parser-blocking inline `<script>`
 * executes as soon as `document.documentElement` exists, before `<body>` paints.
 *
 * Next calls the callback once per flush of the streamed response, so it answers only the first
 * time; otherwise every chunk of the page repeats the script.
 */
export default function ThemeBootScript({
  siteTheme,
  fonts = DEFAULT_FONT_SETTINGS,
  layout = DEFAULT_SITE_LAYOUT,
  reading = DEFAULT_SITE_READING,
  festivals = DEFAULT_FESTIVALS,
  nonce,
}: {
  siteTheme: SiteTheme;
  fonts?: FontSettings;
  layout?: SiteLayout;
  reading?: SiteReading;
  festivals?: FestivalSettings;
  /** The page's nonce, without which the browser refuses an inline script (`lib/contentPolicy.ts`). */
  nonce?: string;
}) {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return (
      <script
        id="theme-boot"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: themeFrameScript() + themeBootScript(siteTheme, fonts, layout, reading) + festivalBootScript(festivals, today()),
        }}
      />
    );
  });
  return null;
}
