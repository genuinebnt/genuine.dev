/**
 * The reader's last few searches, kept only in their browser, shown when the
 * palette opens empty.
 */

const KEY = "folio:recent-searches";
const KEEP = 6;

/** `scope` keeps each field's history apart ("wiki", "library"); the palette uses the unscoped list. */
const keyFor = (scope?: string) => (scope ? `${KEY}:${scope}` : KEY);

export function readRecentSearches(scope?: string): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(keyFor(scope)) ?? "[]") as unknown;
    return Array.isArray(stored) ? stored.filter((q): q is string => typeof q === "string").slice(0, KEEP) : [];
  } catch {
    return [];
  }
}

/** Newest first, without repeats; ignores blanks. */
export function withRecentSearch(recent: string[], query: string): string[] {
  const q = query.trim();
  if (!q) return recent;
  return [q, ...recent.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, KEEP);
}

export function rememberSearch(query: string, scope?: string): void {
  try {
    localStorage.setItem(keyFor(scope), JSON.stringify(withRecentSearch(readRecentSearches(scope), query)));
  } catch {
    // Storage blocked (private mode): the palette works without its history.
  }
}
