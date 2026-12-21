import { API, type PostItem, type PostNavItem } from "./api";
import { deriveTopic } from "./topic";

/** A note, and the post that links to it with `[[slug]]` when it grew into one. */
export type TilNote = PostItem & { grew_into: PostNavItem | null };

/** Every published TIL, newest first (`GET /api/til`); empty when the API is unreachable. */
export async function fetchTils(): Promise<TilNote[]> {
  try {
    const res = await fetch(`${API}/api/til`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as TilNote[];
  } catch {
    return [];
  }
}

/** "Oct 30", the day a note shows under. */
export function tilDay(date: string | null): string {
  if (!date) return "";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The small line under a note's title: what it says in a few words, then its topic. */
export function tilDetail(note: Pick<PostItem, "summary" | "metadata">, topicName: string | null): string {
  const topic = deriveTopic(note.metadata) ? topicName : null;
  return [note.summary, topic].filter(Boolean).join(" · ");
}

/** The topics that have at least one note, most notes first, so the chips never offer an empty result. */
export function tilTopics(notes: Pick<PostItem, "metadata">[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    const key = deriveTopic(note.metadata);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Notes in `topic` (any when null) whose title or summary holds every word of `query`, order kept. */
export function filterTils<T extends Pick<PostItem, "title" | "summary" | "metadata">>(notes: T[], topic: string | null, query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter((note) => {
    if (topic && deriveTopic(note.metadata) !== topic) return false;
    const text = `${note.title} ${note.summary ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
