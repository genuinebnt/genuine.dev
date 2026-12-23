import { askApi } from "./speed/answers";

/** One written part of a series, in reading order. */
export type SeriesPart = {
  slug: string;
  title: string;
  summary: string | null;
  /** 1-based and gapless within the series. */
  part: number;
  /** A word or two naming the part within the series; null shows the part number. */
  label: string | null;
  reading_min: number;
  status: "draft" | "published";
  date: string | null;
  topic: string | null;
  tags: string[];
};

export type SeriesStatus = "in_progress" | "complete";

/** The series record (`/api/series`). Public reads carry published parts only. */
export type SeriesRecord = {
  slug: string;
  name: string;
  description: string;
  status: SeriesStatus;
  /** Titles announced but not written yet, read after the written parts. */
  planned_parts: string[];
  /** "What you'll be able to do" cards, in the order shown (`domain::SeriesOutcome`). */
  outcomes: SeriesOutcome[];
  /** What a reader can do once every part is read, in the author's one sentence; empty leaves it out. */
  completion: string;
  parts: SeriesPart[];
};

/** The board's box styles for an outcome diagram (`domain::BoxTone`). */
export type BoxTone = "plain" | "outline" | "filled" | "violet" | "green" | "bad" | "dashed";

/** A step of an outcome's diagram (`domain::DiagramToken`). */
export type DiagramToken =
  | { kind: "box"; text: string; tone: BoxTone }
  | { kind: "arrow"; glyph: "→" | "←" | "↔" | "⇄" };

/** One outcome card: what a part lets the reader do, in a word, a line and a small diagram. */
export type SeriesOutcome = { label: string; part: number; text: string; diagram: DiagramToken[] };

/** Every series, for the reading pages. Empty when the API is unreachable, like
 *  the other listings in `lib/api.ts`. */
export async function fetchSeriesList(): Promise<SeriesRecord[]> {
  try {
    return await fetchSeriesListOrThrow();
  } catch {
    return [];
  }
}

/** Like `fetchSeriesList`, but a failed fetch throws: a series is "found" only if the list has it. */
export async function fetchSeriesListOrThrow(): Promise<SeriesRecord[]> {
  const res = await askApi("/api/series");
  if (!res.ok) throw new Error(`GET /api/series → ${res.status}`);
  return (await res.json()) as SeriesRecord[];
}

/** One series, or `null` when there is no series at that address. */
export async function fetchSeries(slug: string): Promise<SeriesRecord | null> {
  const res = await askApi(`/api/series/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /api/series/${slug} → ${res.status}`);
  return (await res.json()) as SeriesRecord;
}

export function totalReadingMin(series: Pick<SeriesRecord, "parts">): number {
  return series.parts.reduce((sum, part) => sum + part.reading_min, 0);
}

/** The series' topic is its first part's: a series reads as one subject. */
export function seriesTopic(series: Pick<SeriesRecord, "parts">): string {
  return series.parts[0]?.topic ?? "";
}

/** The series the bare `/series` opens on: the first one still being written, else the first listed. */
export function defaultSeries(list: SeriesRecord[]): SeriesRecord | undefined {
  return list.find((s) => s.status === "in_progress") ?? list[0];
}
