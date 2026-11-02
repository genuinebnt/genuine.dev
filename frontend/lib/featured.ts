import { API } from "./api";
import { authed } from "./admin/client";
import { HOME_FEATURED_SLOTS } from "./home";

/** The articles Home features, in the owner's order: the first fills the lead card. */
export const MAX_FEATURED = 12;

/** Empty on any failure: Home then falls back to the newest posts rather than not rendering. */
export async function fetchFeatured(): Promise<string[]> {
  try {
    const res = await fetch(`${API}/api/featured`, { cache: "no-store" });
    if (!res.ok) return [];
    return ((await res.json()) as { slugs: string[] }).slugs;
  } catch {
    return [];
  }
}

export async function saveFeatured(slugs: string[]): Promise<void> {
  await authed("/api/admin/featured", { method: "PUT", body: JSON.stringify({ slugs }) });
}

/** What a position in the list fills on Home. */
export function slotName(index: number): string {
  if (index === 0) return "Lead";
  return index < HOME_FEATURED_SLOTS ? `Side ${index}` : "Spare";
}

/** Moves one entry to a new position; out-of-range or no-op moves return the list unchanged. */
export function moveEntry<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [entry] = next.splice(from, 1);
  next.splice(to, 0, entry);
  return next;
}
