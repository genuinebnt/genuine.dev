import { API, type PostItem } from "./api";
import { deriveTopic } from "./topic";

/** Every published TIL, newest first (`GET /api/til`); empty when the API is unreachable. */
export async function fetchTils(): Promise<PostItem[]> {
  try {
    const res = await fetch(`${API}/api/til`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as PostItem[];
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
