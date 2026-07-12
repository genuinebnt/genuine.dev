import Script from "next/script";
import { themeBootScript, type SiteTheme } from "../lib/theme";

/**
 * Blocking theme boot — must run before first paint (no flash). App Router
 * hoists a root-layout `beforeInteractive` script into `<head>` automatically;
 * the lint rule below only recognizes the Pages Router's `pages/_document.js`
 * placement and doesn't know about this App Router usage.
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
    // eslint-disable-next-line @next/next/no-before-interactive-script-outside-document
    <Script
      id="theme-boot"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: themeBootScript(siteTheme, customSlugs, topicColors) }}
    />
  );
}
