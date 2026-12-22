import { READ_PERCENT } from "./readHistory";

/**
 * The Home page's numbers that depend on this reader's own history (kept in their
 * browser), so only client components import this.
 */

/** Minutes still to read at `percent` through a post of `readingMin` minutes. */
export function minutesLeft(readingMin: number, percent: number): number {
  return Math.ceil(readingMin * (1 - percent / 100));
}

export type PartState = "read" | "current" | "unread" | "planned";

export type SeriesStage = {
  phase: "done" | "reading" | "ahead";
  read: number;
  total: number;
  minutesLeft: number;
  /** One per published part, then one per planned part. */
  parts: PartState[];
};

/**
 * Where this reader is in a series: finished, reading (the first unread part is current),
 * or not started. `percentOf` is the reader's progress through a part, null if never opened.
 */
export function seriesStage(
  series: { parts: { slug: string; reading_min: number }[]; planned_parts: string[] },
  percentOf: (slug: string) => number | null,
): SeriesStage {
  const isRead = series.parts.map((p) => (percentOf(p.slug) ?? 0) >= READ_PERCENT);
  const read = isRead.filter(Boolean).length;
  const started = series.parts.some((p) => percentOf(p.slug) !== null);
  const total = series.parts.length;
  const phase = total > 0 && read === total ? "done" : started ? "reading" : "ahead";
  const current = phase === "reading" ? isRead.indexOf(false) : -1;
  const minutes = series.parts.reduce(
    (sum, p, i) => sum + (isRead[i] ? 0 : minutesLeft(p.reading_min, percentOf(p.slug) ?? 0)),
    0,
  );
  const parts: PartState[] = [
    ...isRead.map((r, i): PartState => (r ? "read" : i === current ? "current" : "unread")),
    ...series.planned_parts.map((): PartState => "planned"),
  ];
  return { phase, read, total, minutesLeft: minutes, parts };
}

/**
 * What a series card's one button does for this reader: continue at the part they are on, start, read again, or follow when
 * there is nothing to open (caught up with more to come, or no part out yet). Null when there is neither.
 */
export type SeriesStep = { kind: "open"; index: number; verb: "Continue" | "Start" | "Read again" } | { kind: "follow" } | null;

export function seriesStep(series: { status: "in_progress" | "complete"; parts: unknown[]; planned_parts: string[] }, stage: SeriesStage): SeriesStep {
  if (series.parts.length === 0) return series.status === "in_progress" ? { kind: "follow" } : null;
  if (stage.phase === "done") return series.planned_parts.length > 0 ? { kind: "follow" } : { kind: "open", index: 0, verb: "Read again" };
  if (stage.phase === "reading") return { kind: "open", index: Math.max(0, stage.parts.indexOf("current")), verb: "Continue" };
  return { kind: "open", index: 0, verb: "Start" };
}

export type ContinueItem =
  | { kind: "post"; slug: string; percent: number }
  | { kind: "next"; slug: string; seriesName: string; part: number; total: number };

/**
 * The continue strip: posts this reader started and hasn't finished (newest first), then the
 * next unread part of each series they're partway through, up to `limit` items.
 */
export function continueItems(
  started: { slug: string; percent: number }[],
  series: { name: string; parts: { slug: string; part: number }[] }[],
  percentOf: (slug: string) => number | null,
  limit: number,
): ContinueItem[] {
  const items: ContinueItem[] = started.map((s) => ({ kind: "post", slug: s.slug, percent: s.percent }));
  const listed = new Set(items.map((i) => i.slug));
  for (const s of series) {
    const anyRead = s.parts.some((p) => (percentOf(p.slug) ?? 0) >= READ_PERCENT);
    const next = s.parts.find((p) => (percentOf(p.slug) ?? 0) < READ_PERCENT);
    if (!anyRead || !next || listed.has(next.slug)) continue;
    items.push({ kind: "next", slug: next.slug, seriesName: s.name, part: next.part, total: s.parts.length });
    listed.add(next.slug);
  }
  return items.slice(0, limit);
}

export type TrackStop = { slug: string; filled: number; read: boolean; here: boolean };

/**
 * One stop per published part of a series, filled by what the reader actually read: a part counts
 * as read at `READ_PERCENT`, and earlier parts are never assumed read.
 */
export function trackStops(parts: { slug: string }[], percentOf: (slug: string) => number | null, hereSlug: string): TrackStop[] {
  return parts.map((part) => {
    const percent = percentOf(part.slug) ?? 0;
    const read = percent >= READ_PERCENT;
    return { slug: part.slug, filled: read ? 100 : percent, read, here: part.slug === hereSlug };
  });
}
