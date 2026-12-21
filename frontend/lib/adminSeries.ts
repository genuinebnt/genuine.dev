/**
 * The Library's Series collection (docs/redesign Library, rail "Series"): each
 * series with its parts in reading order, the posts in no series, and the
 * outcome cards the owner writes for the series page. Pure and DOM-free, so the
 * drag and keyboard moves have one tested source of truth.
 */
import type { AdminItem } from "./admin/types";
import type { DiagramToken, SeriesOutcome, SeriesPart, SeriesRecord } from "./series";

export type SeriesGroup<Row> = { series: SeriesRecord; parts: Row[] };

/** Each series with its parts as Library rows, in reading order, plus the posts
 *  in no series (by title). A part the rows don't carry (deleted since) is skipped. */
export function groupSeries<Row extends Pick<AdminItem, "slug" | "title" | "kind" | "series">>(
  series: SeriesRecord[],
  rows: Row[],
): { groups: SeriesGroup<Row>[]; loose: Row[] } {
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const groups = [...series]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((record) => ({
      series: record,
      parts: [...record.parts]
        .sort((a, b) => a.part - b.part)
        .flatMap((part) => bySlug.get(part.slug) ?? []),
    }));
  const loose = rows
    .filter((r) => r.kind === "post" && r.series === null)
    .sort((a, b) => a.title.localeCompare(b.title));
  return { groups, loose };
}

/**
 * The series as they read once `slug` holds `order` as its parts: the parts are numbered again from 1 and a post taken
 * from another series leaves it, as the server renumbers them. Lets a move show before the server has answered.
 */
export function withParts(series: SeriesRecord[], slug: string, order: string[]): SeriesRecord[] {
  const known = new Map(series.flatMap((record) => record.parts.map((part) => [part.slug, part] as const)));
  const moved = new Set(order);
  const placed = (part: string, at: number): SeriesPart => ({
    ...(known.get(part) ?? { slug: part, title: part, summary: null, label: null, reading_min: 0, status: "draft", date: null, topic: null, tags: [] }),
    part: at + 1,
  });
  return series.map((record) => {
    if (record.slug === slug) return { ...record, parts: order.map(placed) };
    const kept = record.parts.filter((part) => !moved.has(part.slug));
    return kept.length === record.parts.length ? record : { ...record, parts: kept.map((part, at) => ({ ...part, part: at + 1 })) };
  });
}

/** `order` with `slug` moved (or added) just before `before`; `null` appends it. */
export function placeBefore(order: string[], slug: string, before: string | null): string[] {
  const rest = order.filter((s) => s !== slug);
  const at = before === null ? -1 : rest.indexOf(before);
  return at === -1 ? [...rest, slug] : [...rest.slice(0, at), slug, ...rest.slice(at)];
}

/** `order` with `slug` one place earlier (-1) or later (+1); unchanged at either end. */
export function shift(order: string[], slug: string, by: -1 | 1): string[] {
  const from = order.indexOf(slug);
  const to = from + by;
  if (from === -1 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

// The limits `domain::SeriesOutcome` checks, so the form can stop at them.
export const OUTCOME_LIMITS = { outcomes: 6, label: 16, text: 140, box: 10, steps: 7 } as const;
/** `domain::Series` caps the completion card's sentence at this many characters. */
export const COMPLETION_LIMIT = 280;

export const ARROW_GLYPHS = ["→", "←", "↔", "⇄"] as const;
export type ArrowGlyph = (typeof ARROW_GLYPHS)[number];

/** A new outcome card: one box, ready to name. */
export function blankOutcome(part: number): SeriesOutcome {
  return { label: "", part, text: "", diagram: [{ kind: "box", text: "", tone: "outline" }] };
}

/** The next step a diagram gains: an arrow after a box, a box after an arrow. */
export function nextStep(diagram: DiagramToken[]): DiagramToken {
  const last = diagram[diagram.length - 1];
  return last?.kind === "box" ? { kind: "arrow", glyph: "→" } : { kind: "box", text: "", tone: "plain" };
}

/** Why an outcome card can't be saved yet, or `null` when the server will take it. */
export function outcomeProblem(outcome: SeriesOutcome): string | null {
  if (!outcome.label.trim()) return "Give it a label.";
  if (!outcome.text.trim()) return "Say what the reader can do.";
  if (outcome.diagram.length === 0) return "Add a step to the diagram.";
  if (outcome.diagram.some((t) => t.kind === "box" && !t.text.trim())) return "Name every box.";
  return null;
}

/** Planned part titles from the form's one-per-line text. */
export function plannedFromText(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
