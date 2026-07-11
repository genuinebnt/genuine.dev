import Script from "next/script";
import { themeBootScript, type SiteTheme } from "../lib/theme";

/** Blocking theme boot — must run before first paint (no flash). */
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
    <Script
      id="theme-boot"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: themeBootScript(siteTheme, customSlugs, topicColors) }}
    />
  );
}
