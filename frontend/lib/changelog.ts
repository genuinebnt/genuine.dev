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

/** Notes grouped under their day, keeping the newest-first order of `items`. */
export function groupByDay(items: ChangelogItem[]): { date: string; items: ChangelogItem[] }[] {
  const days: { date: string; items: ChangelogItem[] }[] = [];
  for (const item of items) {
    const last = days[days.length - 1];
    if (last?.date === item.date) last.items.push(item);
    else days.push({ date: item.date, items: [item] });
  }
  return days;
}
