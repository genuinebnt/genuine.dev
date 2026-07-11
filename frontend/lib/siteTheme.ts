import { API } from "./api";
import { getToken } from "./auth/session";
import { SITE_THEME_FALLBACK, type SiteTheme } from "./theme";
import type { CustomTheme } from "./customTheme";

/**
 * The site default, read from the server. Used by the root layout before first paint,
 * so every visitor renders the owner's theme rather than the browser's own copy.
 *
 * A theme is never worth failing a page render over: if the API is unreachable, serve
 * the built-in default.
 */
export async function fetchSiteTheme(): Promise<SiteTheme> {
  try {
    const res = await fetch(`${API}/api/theme`, { cache: "no-store" });
    if (!res.ok) return SITE_THEME_FALLBACK;
    return (await res.json()) as SiteTheme;
  } catch {
    return SITE_THEME_FALLBACK;
  }
}

/** Admin save. Rejects on a non-2xx so the caller can surface the failure. */
export async function saveSiteTheme(theme: SiteTheme): Promise<void> {
  const res = await fetch(`${API}/api/admin/theme`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${getToken() ?? ""}`,
    },
    body: JSON.stringify(theme),
  });
  if (!res.ok) throw new Error(`saving theme → ${res.status}`);
}

/** Owner-defined custom themes. Server-read so their CSS is present before first paint. */
export async function fetchCustomThemes(): Promise<CustomTheme[]> {
  try {
    const res = await fetch(`${API}/api/custom-themes`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as CustomTheme[];
  } catch {
    return [];
  }
}

/** Replace the whole custom-theme list. */
export async function saveCustomThemes(themes: CustomTheme[]): Promise<void> {
  const res = await fetch(`${API}/api/admin/custom-themes`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${getToken() ?? ""}`,
    },
    body: JSON.stringify(themes),
  });
  if (!res.ok) throw new Error(`saving custom themes → ${res.status}`);
}

export interface TopicColor {
  key: string;
  color: string;
}

/** Owner topic-accent overrides/additions. Server-read so a post page renders themed. */
export async function fetchTopicColors(): Promise<TopicColor[]> {
  try {
    const res = await fetch(`${API}/api/topic-colors`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as TopicColor[];
  } catch {
    return [];
  }
}

/** Replace the whole topic-colour list. */
export async function saveTopicColors(colors: TopicColor[]): Promise<void> {
  const res = await fetch(`${API}/api/admin/topic-colors`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${getToken() ?? ""}`,
    },
    body: JSON.stringify(colors),
  });
  if (!res.ok) throw new Error(`saving topic colours → ${res.status}`);
}
