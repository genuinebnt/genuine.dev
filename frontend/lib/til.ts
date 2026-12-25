import { getFromApi, type PostItem, type PostNavItem } from "./api";
import { deriveTopic } from "./topic";
import { DAY_MS } from "./dates";

/** A note with its rendered text, and the post that links to it with `[[slug]]` when it grew into one. */
export type TilNote = PostItem & { grew_into: PostNavItem | null; body_html: string };

/** Every published TIL, newest first (`GET /api/til`); a failed fetch throws, so the notes' own page never says there are none. */
export const fetchTilsOrThrow = () => getFromApi<TilNote[]>("/api/til");

/** The same for pages that are about something else; empty when the API is unreachable. */
export const fetchTils = (): Promise<TilNote[]> => fetchTilsOrThrow().catch(() => []);

/** Seven days, `from` to `to` inclusive (`YYYY-MM-DD`), and how many notes are dated in them. */
export type NoteWeek = { from: string; to: string; count: number };

const dayNumber = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / DAY_MS;
const dayText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** The last `weeks` weeks, oldest first, the newest ending on `today`. */
export function noteWeeks(notes: Pick<PostItem, "date">[], today: string, weeks = 26): NoteWeek[] {
  const last = dayNumber(today);
  const counts = new Array<number>(weeks).fill(0);
  for (const note of notes) {
    if (!note.date) continue;
    const age = Math.floor((last - dayNumber(note.date)) / 7);
    if (age >= 0 && age < weeks) counts[weeks - 1 - age] += 1;
  }
  return counts.map((count, index) => {
    const to = last - (weeks - 1 - index) * 7;
    return { from: dayText(to - 6), to: dayText(to), count };
  });
}

/** Whether a note's date falls in the week. */
export function inWeek(date: string | null, week: NoteWeek): boolean {
  const day = date?.slice(0, 10);
  return !!day && day >= week.from && day <= week.to;
}

/** The topics that have at least one note, most notes first, so the chips never offer an empty result. */
export function tilTopics(notes: Pick<PostItem, "metadata">[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    const key = deriveTopic(note.metadata);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "en"));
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
