import { API } from "./apiBase";

/** One change note with the page it belongs to, as `/api/changes` carries it. */
export type ChangelogItem = { id: string; date: string; note: string; title: string; path: string; topic: string };
export type ChangelogPage = { items: ChangelogItem[]; next_cursor: string | null };

const EMPTY_PAGE: ChangelogPage = { items: [], next_cursor: null };

/** A page of the changelog, newest first; `topic` keeps one topic's posts. Never throws: an unreachable API reads as empty. */
export async function fetchChangelog(topic?: string, cursor?: string): Promise<ChangelogPage> {
  const query = new URLSearchParams();
  if (topic) query.set("topic", topic);
  if (cursor) query.set("cursor", cursor);
  try {
    const res = await fetch(`${API}/api/changes?${query}`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as ChangelogPage) : EMPTY_PAGE;
  } catch {
    return EMPTY_PAGE;
  }
}

/** What this browser remembers of its last look at the changelog: the day, and the newest entry there then. */
export type ChangelogVisit = { day: string; top: string };

/** How many of `items` (newest first) are newer than the visit. */
export function newSince(items: Pick<ChangelogItem, "id" | "date">[], visit: ChangelogVisit): number {
  const at = items.findIndex((item) => item.id === visit.top);
  // The entry seen then may be further down than what is loaded, or gone with its post.
  return at >= 0 ? at : items.filter((item) => item.date > visit.day).length;
}

const VISIT_KEY = "changelog-visit";
let previous: ChangelogVisit | null | undefined;

/** The visit before this one. Read once per page load, so recording this visit does not change the answer. */
export function previousVisit(): ChangelogVisit | null {
  if (previous === undefined) {
    try {
      const parsed = JSON.parse(localStorage.getItem(VISIT_KEY) ?? "null") as ChangelogVisit | null;
      previous = typeof parsed?.day === "string" && typeof parsed.top === "string" ? parsed : null;
    } catch {
      previous = null;
    }
  }
  return previous;
}

export function recordVisit(visit: ChangelogVisit): void {
  previousVisit();
  try {
    localStorage.setItem(VISIT_KEY, JSON.stringify(visit));
  } catch {
    // Without storage every visit reads as the first one.
  }
}
