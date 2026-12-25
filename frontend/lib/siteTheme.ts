import { authed } from "./admin/client";
import { SITE_THEME_FALLBACK, type SiteTheme } from "./theme";
import { DEFAULT_SITE_LAYOUT, type SiteLayout } from "./siteLayout";
import { DEFAULT_FONT_SETTINGS, type FontSettings } from "./fonts";
import { DEFAULT_FESTIVALS, withEveryFestival, type FestivalSettings, type SentFestivals } from "./festivals";
import { DEFAULT_SITE_READING, type SiteReading } from "./siteReading";
import { DEFAULT_HOME_LAYOUT, type HomeLayout } from "./homeLayout";
import type { PublicNotice } from "./siteNotice";
import { DEFAULT_ANALYTICS_RULES, type AnalyticsRules } from "./analyticsRules";
import { DEFAULT_FEED_SETTINGS, type FeedSettings } from "./feedSettings";
import { DEFAULT_TIME_SETTINGS, type TimeSettings } from "./dates";
import { DEFAULT_SITE_FEATURES, DEFAULT_SITE_WORDS, type SiteFeatures, type SiteWords } from "./siteFeatures";
import { publicSetting } from "./publicSetting";

/** The site default, read from the server. Used by the root layout before first paint,
 *  so every visitor renders the owner's theme rather than the browser's own copy. */
export const fetchSiteTheme = publicSetting<SiteTheme>("/api/theme", SITE_THEME_FALLBACK);

/** Admin save. Rejects on a non-2xx so the caller can surface the failure. */
export async function saveSiteTheme(theme: SiteTheme): Promise<void> {
  await authed("/api/admin/theme", { method: "PUT", body: JSON.stringify(theme) });
}

/** The owner's page widths. Server-read so the first paint already has them. */
export const fetchSiteLayout = publicSetting<SiteLayout>("/api/layout", DEFAULT_SITE_LAYOUT);

/** Admin save. */
export async function saveSiteLayout(layout: SiteLayout): Promise<void> {
  await authed("/api/admin/layout", { method: "PUT", body: JSON.stringify(layout) });
}

/** The site's chosen fonts, read from the server. Same "before first paint" reasoning
 *  as `fetchSiteTheme` — a visitor's first render must already be in the owner's fonts. */
export const fetchFontSettings = publicSetting<FontSettings>("/api/fonts", DEFAULT_FONT_SETTINGS);

/** Admin save. */
export async function saveFontSettings(fonts: FontSettings): Promise<void> {
  await authed("/api/admin/fonts", { method: "PUT", body: JSON.stringify(fonts) });
}

/** Public read, server-side before first paint; falls back to the defaults if the API is unreachable. */
export const fetchSiteReading = publicSetting<SiteReading>("/api/reading-defaults", DEFAULT_SITE_READING);

/** Admin save. Rejects on a non-2xx so the caller can surface the failure. */
export async function saveSiteReading(reading: SiteReading): Promise<void> {
  await authed("/api/admin/reading-defaults", { method: "PUT", body: JSON.stringify(reading) });
}

/** Which festivals the site dresses up for, and when. */
export const fetchFestivals = publicSetting<SentFestivals, FestivalSettings>("/api/festivals", withEveryFestival(DEFAULT_FESTIVALS), withEveryFestival);

/** Admin save. Rejects with the server's reason if a date is not one. */
export async function saveFestivals(settings: FestivalSettings): Promise<void> {
  await authed("/api/admin/festivals", { method: "PUT", body: JSON.stringify(settings) });
}

/** Home's sections and their order. Server-read, so the page renders in the owner's order on first paint. */
export const fetchHomeLayout = publicSetting<HomeLayout>("/api/home-layout", DEFAULT_HOME_LAYOUT);

/** Admin save. Rejects with the server's reason if a section is missing or the hero is moved. */
export async function saveHomeLayout(layout: HomeLayout): Promise<void> {
  await authed("/api/admin/home-layout", { method: "PUT", body: JSON.stringify(layout) });
}

/** The notice readers see now, or `null`. */
export const fetchPublicNotice = publicSetting<PublicNotice | null>("/api/site-notice", null);

/** What the tracker leaves out. Server-read, so the beacon knows before the first view opens. */
export const fetchAnalyticsRules = publicSetting<AnalyticsRules>("/api/analytics-rules", DEFAULT_ANALYTICS_RULES);

/** Admin save. */
export async function saveAnalyticsRules(rules: AnalyticsRules): Promise<void> {
  await authed("/api/admin/analytics-rules", { method: "PUT", body: JSON.stringify(rules) });
}

/** What the feeds carry and whether topic and series feeds exist. Server-read, so pages only link feeds that exist. */
export const fetchFeedSettings = publicSetting<FeedSettings>("/api/feed-settings", DEFAULT_FEED_SETTINGS);

/** Admin save. */
export async function saveFeedSettings(settings: FeedSettings): Promise<void> {
  await authed("/api/admin/feed-settings", { method: "PUT", body: JSON.stringify(settings) });
}

/** Which optional features are on, and the owner's names for the sections. Server-read, so a switched-off page is gone from the first byte. */
export const fetchSiteFeatures = publicSetting<SiteFeatures>("/api/site-features", DEFAULT_SITE_FEATURES);
export const fetchSiteWords = publicSetting<SiteWords>("/api/site-words", DEFAULT_SITE_WORDS);

/** Zone, date style, week start and clock. Server-read, so server and browser write every date the same way. */
export const fetchTimeSettings = publicSetting<TimeSettings>("/api/time-settings", DEFAULT_TIME_SETTINGS);
