/**
 * Make it visual and the visual pass (AGENT-PLAN §65.4 C2 and C3): what a layout proposal is held to before it is shown,
 * and which blocks of a post are worth asking about.
 *
 * The server already refuses a layout that does not render or that uses a directive, colour or tone the catalogue lacks;
 * `invalidReason` repeats the catalogue checks here so a proposal that arrives some other way (a stale server, a mocked
 * one) is still never shown. The rest is local and needs no model: the report on a layout (words kept, the accessibility
 * and motion audit) and the editor's own rules for which blocks to put in front of the model.
 */

import type { AccessIssue } from "./renderWasm";
import catalogue from "./catalogue.generated.json";
import { kindOf } from "./blockKinds";
import { meaningDelta, shapeOnlyTargets, type MeaningDelta } from "./convert";

/** One proposed layout, as the server returns it. */
export interface Layout {
  name: string;
  note: string;
  markdown: string;
  directives: string[];
}

/** One place the visual pass points at: the block (by the caller's number) and what to put there instead. */
export interface Place {
  id: number;
  kind: string;
  why: string;
  markdown: string;
  directives: string[];
}

const CONTENT_NAMES = new Set(catalogue.directives.filter((spec) => spec.content).flatMap((spec) => [spec.name, ...spec.aliases, ...spec.children]));
const PAGE_ONLY = new Set(catalogue.directives.filter((spec) => !spec.content).map((spec) => spec.name));

const OPENING = /^:::([a-z][a-z-]*)(?:\s+(.*))?$/;

/** Why a proposal may not be shown, or `null` when the catalogue accepts it: every directive exists for posts, every colour and tone is one the site has. */
export function invalidReason(markdown: string): string | null {
  if (!markdown.trim()) return "it is empty";
  let fence = false;
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (/^(`{3,}|~{3,})/.test(line)) fence = !fence;
    if (fence) continue;
    const open = OPENING.exec(line);
    if (!open) continue;
    const [, name, args = ""] = open;
    if (PAGE_ONLY.has(name)) return `:::${name} belongs to one page of the site, not a post`;
    if (!CONTENT_NAMES.has(name)) return `:::${name} is not a block this site has`;
    for (const choices of catalogue.choices.filter((entry) => entry.directive === name)) {
      const word = args.split(/\s+/)[0] ?? "";
      const bare = word !== "" && !word.startsWith('"');
      if (bare && (args.includes('"') || !choices.or_title) && !choices.values.includes(word)) return `\`${word}\` is not a ${choices.argument} the site has`;
    }
  }
  return null;
}

/** What the card says about a layout beside its preview. */
export interface LayoutReport {
  meaning: MeaningDelta;
  /** The share of the original's statements still there, 0 to 1. */
  kept: number;
  /** Accessibility and motion problems the layout adds. */
  audit: AccessIssue[];
  /** Why the layout cannot be used, when it cannot. */
  invalid: string | null;
  /** True when nothing stands in the way of "Use layout". */
  ok: boolean;
}

/** How a layout reads against the section it would replace; `audit` is what the renderer's access audit says the layout adds. */
export function layoutReport(original: string, layout: Pick<Layout, "markdown">, audit: AccessIssue[]): LayoutReport {
  const meaning = meaningDelta(original, layout.markdown);
  const total = meaningDelta(original, "").dropped.length;
  const kept = total === 0 ? 1 : (total - meaning.dropped.length) / total;
  const invalid = invalidReason(layout.markdown);
  return { meaning, kept, audit, invalid, ok: invalid === null && audit.length === 0 };
}

/** "Words kept: 100% · accessibility and motion audit passed", the line under the layouts. */
export function reportLine(report: LayoutReport): string {
  const kept = `Words kept: ${Math.round(report.kept * 100)}%`;
  return `${kept} · ${report.audit.length === 0 ? "accessibility and motion audit passed" : `${report.audit.length} accessibility or motion problem${report.audit.length === 1 ? "" : "s"}`}`;
}

/**
 * What a layout's thumbnail shows: the layout without the blocks it starts with that the original starts with too (a heading, an
 * opening paragraph), so the small preview is the part that changed. Never leaves it empty.
 */
export function changedPart(original: string, layout: string): string {
  const split = (text: string) => text.trim().split(/\n{2,}/);
  const before = split(original);
  const after = split(layout);
  let shared = 0;
  while (shared < before.length && shared < after.length - 1 && before[shared] === after[shared] && !/^(:::|```|~~~)/.test(after[shared])) shared += 1;
  return after.slice(shared).join("\n\n");
}

/** The visual pass asks about at most this many blocks. */
export const MAX_CANDIDATES = 8;

/** A block the editor's own rules think could read better as something richer. */
export interface Candidate {
  /** The block's index among the document's top-level blocks. */
  index: number;
  markdown: string;
  /** What the rule saw, for the card's line when the model agrees. */
  reason: string;
}

const SEQUENCE_CUES = /\b(first|second|third|then|next|after that|finally|step \d)\b/gi;
const COMPARISON_CUES = /\b(versus|vs\.?|compared (?:to|with)|whereas|on the other hand)\b/i;

/**
 * The blocks worth putting in front of the model: a list of label-and-text pairs (a matrix or stack), a paragraph that
 * walks through steps (a numbered list or timeline), a paragraph that compares figures (a matrix). Headings, code and
 * blocks that are already a directive or a table are left alone.
 */
export function visualCandidates(blocks: string[]): Candidate[] {
  const found: Candidate[] = [];
  blocks.forEach((markdown, index) => {
    const source = markdown.trim();
    if (!source || /^(#|```|~~~|:::|\||!\[)/.test(source)) return;
    const shape = kindOf(source);
    if (shape === "bullets" || shape === "numbers") {
      const rows = source.split("\n").length;
      if (rows >= 3 && shapeOnlyTargets(source).includes("stack")) found.push({ index, markdown: source, reason: `a list of ${rows} pairs` });
      return;
    }
    if (shape !== null) return;
    if ((source.match(SEQUENCE_CUES) ?? []).length >= 3) found.push({ index, markdown: source, reason: "steps written as a paragraph" });
    else if (COMPARISON_CUES.test(source) && (source.match(/\d+(?:\.\d+)?/g) ?? []).length >= 2) found.push({ index, markdown: source, reason: "a comparison of figures" });
  });
  return found.slice(0, MAX_CANDIDATES);
}

/** Where a diagram would help, when the post has none: the first section of some length that describes things moving between parts. */
export function diagramHint(sections: { heading: string; markdown: string }[], hasDiagram: boolean): { heading: string; why: string } | null {
  if (hasDiagram) return null;
  const flow = /\b(request|response|flows?|calls?|sends?|pipeline|queue|between|gateway|worker|client|server)\b/gi;
  for (const section of sections) {
    const words = section.markdown.split(/\s+/).filter(Boolean).length;
    if (words >= 120 && (section.markdown.match(flow) ?? []).length >= 4) return { heading: section.heading, why: "it describes how parts talk to each other, and the post has no diagram" };
  }
  return null;
}

/** Whether the document already has a figure the visual pass need not suggest. `:::flow` is what the assistant draws boxes and arrows with. */
export function hasFigure(markdown: string): boolean {
  return /^:::(flow|diagram|svg|safe-svg|step-by-step|diagram-sequence|mermaid)\b/m.test(markdown);
}

/** How many "never suggest this" blocks the editor remembers; older ones fall off. */
const REMEMBERED_MAX = 100;

/** `remembered` with `block` added, newest last, at most `REMEMBERED_MAX` long. */
export function remember(remembered: string[], block: string): string[] {
  const text = block.trim();
  return [...remembered.filter((entry) => entry !== text), text].slice(-REMEMBERED_MAX);
}

/** The candidates the author said never to suggest again, left out. */
export function withoutRemembered(candidates: Candidate[], remembered: string[]): Candidate[] {
  const never = new Set(remembered);
  return candidates.filter((candidate) => !never.has(candidate.markdown.trim()));
}
