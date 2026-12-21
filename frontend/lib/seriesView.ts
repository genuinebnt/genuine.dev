import { READ_PERCENT } from "./readPercent";
import type { SeriesPart, SeriesRecord } from "./series";
import { formatMinutes } from "./topicPage";
import { formatDay } from "./dates";

export type PartState = "done" | "reading" | "unstarted";

export type PartReading = { part: SeriesPart; percent: number; state: PartState };

/** Where one reader is in one series: the Series board's hero, rail row and part rows all read from this. */
export type SeriesReading = {
  parts: PartReading[];
  readCount: number;
  /** The part to open next: the first one not yet read. Null once every part is read, or when none is published. */
  next: PartReading | null;
  stage: "unstarted" | "reading" | "finished";
  totalMinutes: number;
  minutesLeft: number;
};

export function partState(percent: number): PartState {
  if (percent >= READ_PERCENT) return "done";
  return percent > 0 ? "reading" : "unstarted";
}

/** `percentOf` answers 0–100 for a part's slug, 0 when this reader never opened it. */
export function seriesReading(series: SeriesRecord, percentOf: (slug: string) => number): SeriesReading {
  const parts = series.parts.map((part) => {
    const percent = Math.min(100, Math.max(0, percentOf(part.slug)));
    return { part, percent, state: partState(percent) };
  });
  const readCount = parts.filter((p) => p.state === "done").length;
  const next = parts.find((p) => p.state !== "done") ?? null;
  const totalMinutes = parts.reduce((sum, p) => sum + p.part.reading_min, 0);
  const minutesLeft = Math.ceil(
    parts.reduce((sum, p) => sum + (p.state === "done" ? 0 : p.part.reading_min * (1 - p.percent / 100)), 0),
  );
  const started = parts.some((p) => p.state !== "unstarted");
  const stage = parts.length > 0 && !next ? "finished" : started ? "reading" : "unstarted";
  return { parts, readCount, next, stage, totalMinutes, minutesLeft };
}

/**
 * Whether `slug` is the last part of a series this reader has now read in full. The series card (`SeriesDone`) says
 * "you finished" there, so the post's own Finished row would say it twice.
 */
export function endsFinishedSeries(series: SeriesRecord, slug: string, percentOf: (slug: string) => number): boolean {
  return series.parts.at(-1)?.slug === slug && seriesReading(series, percentOf).stage === "finished";
}

/** Rail groups in the board's order, empty groups left out. */
export function railGroups(list: SeriesRecord[]): { label: string; series: SeriesRecord[] }[] {
  const groups = [
    { label: "In progress", series: list.filter((s) => s.status === "in_progress") },
    { label: "Complete", series: list.filter((s) => s.status === "complete") },
  ];
  return groups.filter((g) => g.series.length > 0);
}

/** Matches the rail filter against what a reader would remember: the name, the pitch and the part titles. */
export function matchesFilter(series: SeriesRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [series.name, series.description, ...series.parts.map((p) => p.title), ...series.planned_parts]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

// Short function words that read as part of the closing phrase ("…structures *in Rust.*").
const PHRASE_LEADS = new Set(["a", "an", "the", "in", "of", "for", "to", "with", "on", "at", "by", "from", "and"]);

/**
 * Splits a hero title so its closing phrase can take the animated gradient, as every board's
 * `h-hero` does: the last word, plus the short word before it when that word leads the phrase.
 * The full stop is the boards' house style and is added when the title has no end punctuation.
 */
export function heroTitle(title: string): { lead: string; accent: string } {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const tail = words.length > 2 && PHRASE_LEADS.has(words[words.length - 2].toLowerCase()) ? 2 : 1;
  const end = words.slice(-tail).join(" ");
  const accent = /[.!?]$/.test(end) ? end : `${end}.`;
  const lead = words.slice(0, -tail).join(" ");
  return { lead: lead ? `${lead} ` : "", accent };
}

/** The hero's planned-parts pill: "PART 4 PLANNED", "PARTS 4–5 PLANNED", or "PLANNED" before anything is out. */
export function plannedLabel(series: SeriesRecord): string | null {
  const planned = series.planned_parts.length;
  const written = series.parts.length;
  if (written === 0) return "PLANNED";
  if (planned === 0) return null;
  return planned === 1 ? `PART ${written + 1} PLANNED` : `PARTS ${written + 1}–${written + planned} PLANNED`;
}

/** Two-digit part number, as the board prints it. */
export function partNumber(n: number): string {
  return String(n).padStart(2, "0");
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** The completion card's line: "48 minutes across three parts." then the author's sentence, if any. */
export function completionSummary(series: Pick<SeriesRecord, "parts" | "completion">): string {
  const minutes = series.parts.reduce((sum, p) => sum + p.reading_min, 0);
  const count = series.parts.length;
  const parts = count === 1 ? "in one part" : `across ${NUMBER_WORDS[count] ?? count} parts`;
  const length = `${minutes} ${minutes === 1 ? "minute" : "minutes"} ${parts}.`;
  return series.completion ? `${length} ${series.completion}` : length;
}

/** Every tag the series' parts carry, once each, in reading order. */
export function seriesTags(series: Pick<SeriesRecord, "parts">): string[] {
  return [...new Set(series.parts.flatMap((p) => p.tags))];
}

/**
 * The series to suggest after finishing `current`: the next one in the list this reader
 * hasn't finished, wrapping round; null when every other series is finished too.
 */
export function seriesAfter(
  list: SeriesRecord[],
  current: string,
  finished: (series: SeriesRecord) => boolean,
): SeriesRecord | null {
  const at = list.findIndex((s) => s.slug === current);
  const others = [...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))].filter((s) => s.slug !== current);
  return others.find((s) => s.parts.length > 0 && !finished(s)) ?? null;
}

/** "15 Dec": a part's date as the part rows print it. */
export function shortPartDate(iso: string): string {
  return formatDay(iso);
}

/** A step of the card's numbered strip: one per published part, then one per planned part. */
export type StepState = "read" | "current" | "unread" | "planned";

/** The card's big bar: green once caught up, outlined with a progress fill while there is something to read, dashed before part 1. */
export type SeriesBar = {
  tone: "ok" | "go" | "wait";
  text: string;
  /** How far through the part the bar leads to, 0-100; the fill behind the text. */
  percent: number;
  /** The part the bar opens; null when there is nothing to open (caught up, or no part out yet). */
  target: SeriesPart | null;
};

/** What the phone's series card prints (Refresh board 12), computed once so the card and its tests read the same thing. */
export type SeriesCardView = {
  steps: StepState[];
  publishedNames: string[];
  plannedNames: string[];
  bar: SeriesBar;
  /** Left and right of the line under the bar. */
  caption: [string, string];
};

function partsWord(count: number): string {
  return `${count} ${count === 1 ? "part" : "parts"}`;
}

/** The card for one series: steps, names, the bar that says what to do next, and the caption under it. */
export function seriesCardView(series: SeriesRecord, percentOf: (slug: string) => number): SeriesCardView {
  const reading = seriesReading(series, percentOf);
  const total = reading.parts.length;
  const planned = series.planned_parts.length;
  const steps: StepState[] = [
    ...reading.parts.map((p): StepState =>
      p.state === "done" ? "read" : reading.stage === "reading" && p === reading.next ? "current" : "unread",
    ),
    ...series.planned_parts.map((): StepState => "planned"),
  ];
  const publishedNames = series.parts.map((p) => p.label ?? String(p.part));
  const base = { steps, publishedNames, plannedNames: series.planned_parts };

  if (total === 0) {
    const text = planned > 0 ? "Part 1 coming" : "Part 1 in progress";
    return { ...base, bar: { tone: "wait", text, percent: 0, target: null }, caption: [planned > 0 ? `${partsWord(planned)} planned` : "Nothing out yet", ""] };
  }
  if (reading.stage === "finished") {
    const text = planned > 0 ? `Caught up · ${total} of ${total} out` : `Finished · ${total} of ${total}`;
    const left = planned > 0 ? `${partsWord(planned)} coming` : partsWord(total);
    return { ...base, bar: { tone: "ok", text, percent: 100, target: null }, caption: [left, formatMinutes(reading.totalMinutes)] };
  }
  if (reading.stage === "reading" && reading.next) {
    const percent = Math.round(reading.next.percent);
    const text = `Continue · part ${reading.next.part.part}${percent > 0 ? ` · ${percent}%` : ""}`;
    return {
      ...base,
      bar: { tone: "go", text, percent, target: reading.next.part },
      caption: [`${reading.readCount} of ${total} read`, `${formatMinutes(reading.minutesLeft)} left`],
    };
  }
  return {
    ...base,
    bar: { tone: "go", text: "Start · part 1", percent: 0, target: reading.parts[0].part },
    caption: [planned > 0 ? `${total} out · ${planned} coming` : partsWord(total), formatMinutes(reading.totalMinutes)],
  };
}

/** The detail page's part list: written parts, then the next planned one on its own row, the rest folded into one. */
export function plannedRows(series: Pick<SeriesRecord, "parts" | "planned_parts">): {
  next: { number: number; title: string } | null;
  folded: { count: number; titles: string[] } | null;
} {
  const [first, ...rest] = series.planned_parts;
  if (first === undefined) return { next: null, folded: null };
  return {
    next: { number: series.parts.length + 1, title: first },
    folded: rest.length > 0 ? { count: rest.length, titles: rest } : null,
  };
}
