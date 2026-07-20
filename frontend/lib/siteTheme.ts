import { API } from "./api";
import { authed } from "./admin/client";
import { SITE_THEME_FALLBACK, type SiteTheme } from "./theme";
import type { CustomTheme } from "./customTheme";
import { DEFAULT_FONT_SETTINGS, type FontSettings } from "./fonts";

/**
 * Fetches a public (unauthenticated) endpoint, falling back to `fallback` on any
 * failure. A theme/topic-color read is never worth failing a page render over: if
 * the API is unreachable, the caller should serve a built-in default instead.
 */
async function publicGet<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${API}${path}`, { cache: "no-store" });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

/** The site default, read from the server. Used by the root layout before first paint,
 *  so every visitor renders the owner's theme rather than the browser's own copy. */
export const fetchSiteTheme = (): Promise<SiteTheme> => publicGet("/api/theme", SITE_THEME_FALLBACK);

/** Admin save. Rejects on a non-2xx so the caller can surface the failure. */
export async function saveSiteTheme(theme: SiteTheme): Promise<void> {
  await authed("/api/admin/theme", { method: "PUT", body: JSON.stringify(theme) });
}

/** Owner-defined custom themes. Server-read so their CSS is present before first paint. */
export const fetchCustomThemes = (): Promise<CustomTheme[]> => publicGet("/api/custom-themes", []);

/** Replace the whole custom-theme list. */
export async function saveCustomThemes(themes: CustomTheme[]): Promise<void> {
  await authed("/api/admin/custom-themes", { method: "PUT", body: JSON.stringify(themes) });
}

export interface TopicColor {
  key: string;
  color: string;
}

/** Owner topic-accent overrides/additions. Server-read so a post page renders themed. */
export const fetchTopicColors = (): Promise<TopicColor[]> => publicGet("/api/topic-colors", []);

/** Replace the whole topic-colour list. */
export async function saveTopicColors(colors: TopicColor[]): Promise<void> {
  await authed("/api/admin/topic-colors", { method: "PUT", body: JSON.stringify(colors) });
}

/** `fetchTopicColors()`'s array shape, converted to the `{key: color}` map every
 *  reader/page component needs to resolve a topic's accent. */
export function topicColorMap(colors: TopicColor[]): Record<string, string> {
  return Object.fromEntries(colors.map((t) => [t.key, t.color]));
}

/** The site's chosen fonts, read from the server. Same "before first paint" reasoning
 *  as `fetchSiteTheme` — a visitor's first render must already be in the owner's fonts. */
export const fetchFontSettings = (): Promise<FontSettings> =>
  publicGet("/api/fonts", DEFAULT_FONT_SETTINGS);

/** Admin save. */
export async function saveFontSettings(fonts: FontSettings): Promise<void> {
  await authed("/api/admin/fonts", { method: "PUT", body: JSON.stringify(fonts) });
}
