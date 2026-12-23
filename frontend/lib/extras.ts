import { API } from "./api";
import type { SiteFeatures, SiteWords } from "./siteFeatures";

/** How many things each Extras page holds (`GET /api/extras`). */
export type ExtrasCounts = { glossary: number; guestbook: number; til: number; changelog: number };

export const NO_COUNTS: ExtrasCounts = { glossary: 0, guestbook: 0, til: 0, changelog: 0 };

export async function fetchExtrasCounts(): Promise<ExtrasCounts> {
  try {
    const res = await fetch(`${API}/api/extras`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as ExtrasCounts) : NO_COUNTS;
  } catch {
    return NO_COUNTS;
  }
}

export type ExtrasKey = keyof ExtrasCounts;

export type ExtrasTab = { key: ExtrasKey; label: string; href: string; count: number };

/** The switcher across the Extras pages, without the ones the owner has switched off. */
export function extrasTabs(counts: ExtrasCounts, features: SiteFeatures, words: SiteWords): ExtrasTab[] {
  const tabs: (ExtrasTab | false)[] = [
    features.glossary && { key: "glossary", label: "Glossary", href: "/glossary", count: counts.glossary },
    features.guestbook && { key: "guestbook", label: words.guestbook, href: "/guestbook", count: counts.guestbook },
    features.til && { key: "til", label: words.til, href: "/til", count: counts.til },
    { key: "changelog", label: "Changelog", href: "/changelog", count: counts.changelog },
  ];
  return tabs.filter((tab): tab is ExtrasTab => tab !== false);
}
