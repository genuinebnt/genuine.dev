import { themeBootScript, type SiteTheme } from "../lib/theme";

/**
 * Blocking theme boot — must run before first paint (no flash). Rendered as a
 * plain synchronous `<script>` in `<head>`, not `next/script`: `beforeInteractive`
 * only guarantees "before hydration," not "before first paint" — it queues the
 * script source for Next's client runtime to eval once JS loads, which is too
 * late and produces a dark/light flash. A parser-blocking inline `<script>`
 * executes as soon as `document.documentElement` exists, before `<body>` paints.
 */
export default function ThemeBootScript({
  siteTheme,
  customSlugs = [],
  topicColors = {},
}: {
  siteTheme: SiteTheme;
  customSlugs?: string[];
  topicColors?: Record<string, string>;
}) {
  return (
    <script
      id="theme-boot"
      dangerouslySetInnerHTML={{ __html: themeBootScript(siteTheme, customSlugs, topicColors) }}
    />
  );
}
