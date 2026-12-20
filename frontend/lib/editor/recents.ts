/** The Explorer's pinned and recently opened documents (Refresh30, M307): plain lists of slugs, newest first. */

export const PINS_STORAGE_KEY = "editor-pins";
export const RECENT_STORAGE_KEY = "editor-recent";
/** How many documents Recent remembers. */
export const RECENT_LIMIT = 5;

/** A stored list read back; anything that is not a list of strings is an empty list. */
export function parseSlugList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const stored: unknown = JSON.parse(raw);
    return Array.isArray(stored) ? stored.filter((slug): slug is string => typeof slug === "string") : [];
  } catch {
    return [];
  }
}

/** Pins a slug at the top, or unpins it when it is already pinned. */
export function togglePin(pins: string[], slug: string): string[] {
  return pins.includes(slug) ? pins.filter((pinned) => pinned !== slug) : [slug, ...pins];
}

/** Moves a slug to the front of the recent list, once, and keeps the list to its limit. */
export function touchRecent(recent: string[], slug: string): string[] {
  return [slug, ...recent.filter((known) => known !== slug)].slice(0, RECENT_LIMIT);
}
