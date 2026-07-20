"use client";

import { useServerInsertedHTML } from "next/navigation";
import { themeBootScript, type SiteTheme } from "../lib/theme";
import { DEFAULT_FONT_SETTINGS, type FontSettings } from "../lib/fonts";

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
 */
export default function ThemeBootScript({
  siteTheme,
  customSlugs = [],
  topicColors = {},
  fonts = DEFAULT_FONT_SETTINGS,
}: {
  siteTheme: SiteTheme;
  customSlugs?: string[];
  topicColors?: Record<string, string>;
  fonts?: FontSettings;
}) {
  useServerInsertedHTML(() => (
    <script
      id="theme-boot"
      dangerouslySetInnerHTML={{
        __html: themeBootScript(siteTheme, customSlugs, topicColors, fonts),
      }}
    />
  ));
  return null;
}
