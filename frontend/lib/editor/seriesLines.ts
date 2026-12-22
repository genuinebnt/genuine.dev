/**
 * Series continuity (AGENT-PLAN N8), the parts that need a model: the "previously" and "next" lines of this part, and a thing
 * this part names one way and an earlier part another (`retire list` / `limbo list`). The model proposes; everything it says is
 * checked here before it is shown (the words really are where it says, a figure really is in the part it came from), and only
 * the open draft is ever changed: another part, published or not, is never edited.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { SeriesRecord } from "../series";
import type { PartText } from "./seriesContinuity";

/** What is known about the parts around this one. */
export type SeriesContext = {
  name: string;
  part: number;
  /** The part before this one, with its text. */
  previous: PartText | null;
  /** The part after: a written one, or the first announced title not written yet. */
  next: { part: number | null; title: string; summary: string } | null;
  others: PartText[];
};

/** Nothing for a post alone in its series: there is no part to look back or ahead to. */
export function seriesContext(record: SeriesRecord | undefined, own: { slug: string; title: string; part: number }, texts: PartText[]): SeriesContext | null {
  if (!record) return null;
  const previous = texts.filter((text) => text.part < own.part).sort((a, b) => b.part - a.part)[0] ?? null;
  const written = record.parts.filter((part) => part.slug !== own.slug && part.part > own.part).sort((a, b) => a.part - b.part)[0];
  const announced = record.planned_parts.find((title) => title.trim().toLowerCase() !== own.title.trim().toLowerCase());
  const next = written
    ? { part: written.part, title: written.title, summary: written.summary ?? "" }
    : announced
      ? { part: null, title: announced, summary: "" }
      : null;
  return previous || next || texts.length > 0 ? { name: record.name, part: own.part, previous, next, others: texts } : null;
}

/** Room for the material in one request, shared by the draft and the other parts. */
const DRAFT_CHARS = 30_000;
const PART_CHARS = 8_000;

export const seriesInstruction = () =>
  'You keep a series of technical blog posts consistent. You receive JSON: this draft, the part before it (previous), the part after it (next: a title and perhaps a summary) and other parts. Answer with ONLY a JSON object {"recap", "next", "synonyms"}. "recap": one or two plain sentences, to open this draft, saying what the previous part established that this one builds on, using only what previous.text says; null when there is no previous part. "next": one plain sentence, to close this draft, saying what the next part takes up, using only next.title and next.summary; null when there is no next part. "synonyms": up to five {"here", "there", "part"} where the draft and another part call the SAME thing by different names (not spelling or hyphens): "here" is the draft\'s wording copied exactly, "there" is that part\'s wording copied exactly, "part" is its number. Use [] when there is none. No Markdown, no quotes around the sentences, and no figure that the material does not give.';

export function seriesMaterial(draft: string, context: SeriesContext): string {
  return JSON.stringify({
    part: context.part,
    draft: draft.slice(0, DRAFT_CHARS),
    previous: context.previous && { part: context.previous.part, title: context.previous.title, text: context.previous.markdown.slice(0, PART_CHARS) },
    next: context.next,
    others: context.others.filter((other) => other.slug !== context.previous?.slug).slice(0, 6).map((other) => ({ part: other.part, title: other.title, text: other.markdown.slice(0, PART_CHARS) })),
  });
}

export type LineKind = "recap" | "next";

/** A line to put in the draft, and the one already there that it replaces. */
export type SeriesLine = { kind: LineKind; text: string; current: string | null };

export type Synonym = { here: string; there: string; part: number; places: number };

export type SeriesProposals = { recap: SeriesLine | null; next: SeriesLine | null; synonyms: Synonym[]; /** Why something the model said was left out. */ dropped: string[] };

const OPENERS: Record<LineKind, RegExp> = {
  recap: /^(last time|previously|so far|in (the )?(part \d+|the (last|previous|earlier) (part|post)))\b/i,
  next: /^(next( time| part| up)?\b|in (the )?(next (part|post)|part \d+,? (we|next))\b|coming (up|next)\b)/i,
};

/** The draft's own recap or next line, if it has one: the first such paragraph for a recap, the last for a next line. */
export function existingLine(doc: ProseNode, kind: LineKind): { from: number; to: number; text: string } | null {
  const found: { from: number; to: number; text: string }[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name === "paragraph" && OPENERS[kind].test(node.textContent.trim())) found.push({ from: offset, to: offset + node.nodeSize, text: node.textContent });
  });
  return (kind === "recap" ? found[0] : found.at(-1)) ?? null;
}

const MAX_LINE_CHARS = 400;
const MAX_SYNONYMS = 5;
const MAX_TERM_CHARS = 60;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole words, any case, with a plural: `limbo list` also finds `limbo lists`. */
const wording = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}_])${escape(term)}(s|es)?(?![\\p{L}\\p{N}_])`, "giu");
const figures = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/** Where the draft's prose (code aside) says `term`, in document order. */
export function placesOf(doc: ProseNode, term: string): { from: number; to: number; text: string; plural: string }[] {
  const places: { from: number; to: number; text: string; plural: string }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "codeBlock") return false;
    if (!node.isText || node.marks.some((mark) => mark.type.name === "code")) return true;
    for (const match of (node.text ?? "").matchAll(wording(term))) places.push({ from: pos + match.index, to: pos + match.index + match[0].length, text: match[0], plural: match[1] ?? "" });
    return true;
  });
  return places;
}

/** The new wording in the old one's shape: its plural, and its capital if it opened a sentence. */
export function reworded(found: { text: string; plural: string }, there: string): string {
  const word = `${there}${found.plural}`;
  const capital = found.text.charAt(0) !== found.text.charAt(0).toLowerCase();
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

function jsonObject(answer: string): Record<string, unknown> | null {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(answer.slice(start, end + 1));
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The model's answer as things to offer; null when it is not the object asked for. A line is dropped when it carries a figure
 * its source does not have; a pair of names when either is not where the model says, or when either text already uses both.
 */
export function readSeriesAnswer(answer: string, doc: ProseNode, context: SeriesContext): SeriesProposals | null {
  const value = jsonObject(answer);
  if (!value) return null;
  const dropped: string[] = [];
  const own = [context.part, context.previous?.part, context.next?.part].filter((part): part is number => typeof part === "number").map(String);

  const line = (kind: LineKind, source: string | null): SeriesLine | null => {
    const raw = value[kind];
    if (source === null || typeof raw !== "string") return null;
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text || text.length > MAX_LINE_CHARS || /^[#>*-]/.test(text)) return null;
    const known = new Set([...figures(source), ...own]);
    const invented = figures(text).find((figure) => !known.has(figure));
    if (invented) {
      dropped.push(`The ${kind === "recap" ? "recap" : "next line"} gave the figure ${invented}, which ${kind === "recap" ? `part ${context.previous?.part}` : "the next part"} does not.`);
      return null;
    }
    const current = existingLine(doc, kind)?.text ?? null;
    return current === text ? null : { kind, text, current };
  };

  const synonyms: Synonym[] = [];
  const draft = doc.textBetween(0, doc.content.size, "\n");
  const pairs = Array.isArray(value.synonyms) ? value.synonyms : [];
  for (const pair of pairs) {
    const here = typeof pair?.here === "string" ? pair.here.trim() : "";
    const there = typeof pair?.there === "string" ? pair.there.trim() : "";
    const other = context.others.find((part) => part.part === pair?.part);
    if (!other || !here || !there || here.length > MAX_TERM_CHARS || there.length > MAX_TERM_CHARS) continue;
    if (here.toLowerCase() === there.toLowerCase() || synonyms.some((synonym) => synonym.here.toLowerCase() === here.toLowerCase())) continue;
    const places = placesOf(doc, here).length;
    if (places === 0 || !wording(there).test(other.markdown) || wording(here).test(other.markdown) || wording(there).test(draft)) continue;
    synonyms.push({ here, there, part: other.part, places });
    if (synonyms.length === MAX_SYNONYMS) break;
  }

  return {
    recap: line("recap", context.previous?.markdown ?? null),
    next: line("next", context.next ? `${context.next.title} ${context.next.summary}` : null),
    synonyms,
    dropped,
  };
}
