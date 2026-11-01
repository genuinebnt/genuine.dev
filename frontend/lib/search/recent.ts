/**
 * The reader's last few searches, kept only in their browser, shown when the
 * palette opens empty.
 */

const KEY = "folio:recent-searches";
const KEEP = 6;

export function readRecentSearches(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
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

export function rememberSearch(query: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(withRecentSearch(readRecentSearches(), query)));
  } catch {
    // Storage blocked (private mode): the palette works without its history.
  }
}
