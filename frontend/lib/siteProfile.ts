import { API } from "./api";
import { authed } from "./admin/client";
import { DEFAULT_BRAND } from "./pageTitle";

/** Field names match the JSON wire format directly (`domain::SiteProfile` on
 *  the backend), same convention as `SiteTheme`/`FontSettings` — no
 *  camelCase mapping layer. */
export interface SiteProfile {
  brand: string;
  /** One sentence about the site; the footer headline. */
  tagline: string;
  logo_url: string | null;
  favicon_url: string | null;
  github_url: string | null;
  github_enabled: boolean;
  linkedin_url: string | null;
  linkedin_enabled: boolean;
  twitter_url: string | null;
  twitter_enabled: boolean;
  comments_enabled: boolean;
  /** A new comment waits for the owner's approval before readers see it. */
  comments_hold: boolean;
  /** `owner/name` of the repository whose GitHub Discussions the Library lists. */
  discussions_repo: string | null;
}

export const DEFAULT_SITE_PROFILE: SiteProfile = {
  brand: DEFAULT_BRAND,
  tagline: "I build systems and write about how they break.",
  logo_url: null,
  favicon_url: null,
  github_url: null,
  github_enabled: false,
  linkedin_url: null,
  linkedin_enabled: false,
  twitter_url: null,
  twitter_enabled: false,
  comments_enabled: true,
  comments_hold: true,
  discussions_repo: null,
};

/** Server default, same "never fail a page render over this" reasoning as
 *  `fetchSiteTheme` — the brand/logo/socials/comments-toggle all need to be
 *  known before first paint, but a fallback beats a broken page. */
export async function fetchSiteProfile(): Promise<SiteProfile> {
  try {
    const res = await fetch(`${API}/api/profile`, { cache: "no-store" });
    if (!res.ok) return DEFAULT_SITE_PROFILE;
    return (await res.json()) as SiteProfile;
  } catch {
    return DEFAULT_SITE_PROFILE;
  }
}

export async function saveSiteProfile(profile: SiteProfile): Promise<void> {
  await authed("/api/admin/profile", { method: "PUT", body: JSON.stringify(profile) });
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await authed("/api/admin/auth/password", {
    method: "PUT",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}
