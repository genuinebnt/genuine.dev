/**
 * Find and replace over the editor's document.
 *
 * Text is searched block by block, so a match never spans two paragraphs, and positions map
 * straight back to the document: inside a text block every character is one position, and an
 * inline leaf (an image, a footnote reference) is one position that holds no text, so it is
 * stood in for by U+FFFC, which no query can match. Blocks that keep their content as source
 * (directives, raw blocks) are searched in that source and replaced by rewriting it.
 */

import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { describeBlock } from "./blocks";

export type FindOptions = {
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
};

export type FindMatch = {
  /** Text matches: the document range. Source matches: the block's position. */
  from: number;
  to: number;
  /** For a match in a directive's or raw block's source, its offsets in that source. */
  source: { start: number; end: number } | null;
  /** The block's short code, e.g. `P`, `</>`, `SEQ`. */
  code: string;
  /** The heading the match sits under; empty before the document's first heading. */
  section: string;
  before: string;
  match: string;
  after: string;
};

export type FindResult = {
  matches: FindMatch[];
  blocks: number;
  /** Set when a regular expression doesn't compile. */
  error: string | null;
};

const OBJECT = "￼";
const CONTEXT = 18;

function pattern(options: FindOptions): RegExp {
  const body = options.regex ? options.query : options.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const word = options.wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${body})(?![\\p{L}\\p{N}_])` : body;
  return new RegExp(word, `gu${options.caseSensitive ? "" : "i"}`);
}

function blockText(block: Node): string {
  let out = "";
  block.forEach((child) => {
    out += child.isText ? (child.text ?? "") : OBJECT;
  });
  return out;
}

function excerpt(haystack: string, start: number, end: number) {
  const before = haystack.slice(Math.max(0, start - CONTEXT), start);
  return {
    before: (start > CONTEXT ? "…" : "") + before.replaceAll(OBJECT, " ").replace(/\s+/g, " "),
    match: haystack.slice(start, end),
    after: haystack.slice(end, end + CONTEXT).replaceAll(OBJECT, " ").replace(/\s+/g, " ") + (end + CONTEXT < haystack.length ? "…" : ""),
  };
}

function* matchesIn(haystack: string, re: RegExp): Generator<[number, number]> {
  re.lastIndex = 0;
  for (let found = re.exec(haystack); found; found = re.exec(haystack)) {
    // An empty match (`a*`, `^`) would loop forever and replaces nothing useful.
    if (found[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    yield [found.index, found.index + found[0].length];
  }
}

export function findMatches(doc: Node, options: FindOptions): FindResult {
  if (!options.query) return { matches: [], blocks: 0, error: null };
  let re: RegExp;
  try {
    re = pattern(options);
  } catch (error) {
    return { matches: [], blocks: 0, error: error instanceof Error ? error.message : "Invalid pattern" };
  }

  const matches: FindMatch[] = [];
  const blocks = new Set<number>();
  // The top-level block a match is in names it in the results; a paragraph in a callout is
  // listed as the callout's.
  let topLevel = doc.firstChild;
  let section = "";
  doc.descendants((node, pos, parent) => {
    if (parent === doc) {
      topLevel = node;
      if (node.type.name === "heading") section = node.textContent;
    }
    const code = topLevel ? describeBlock(topLevel).code : "P";
    if (node.isTextblock) {
      const haystack = blockText(node);
      for (const [start, end] of matchesIn(haystack, re)) {
        matches.push({ from: pos + 1 + start, to: pos + 1 + end, source: null, code, section, ...excerpt(haystack, start, end) });
        blocks.add(pos);
      }
      return false;
    }
    if (node.type.name === "directive" || node.type.name === "rawBlock") {
      const haystack = String(node.attrs.source ?? "");
      for (const [start, end] of matchesIn(haystack, re)) {
        matches.push({ from: pos, to: pos + node.nodeSize, source: { start, end }, code, section, ...excerpt(haystack, start, end) });
        blocks.add(pos);
      }
      return false;
    }
    return true;
  });
  return { matches, blocks: blocks.size, error: null };
}

/** The text a match is replaced with: `$1` and the like work when searching by pattern. */
export function replacementFor(match: FindMatch, options: FindOptions, replacement: string): string {
  if (!options.regex) return replacement;
  return match.match.replace(pattern(options), replacement);
}

/**
 * Replaces the given matches in one transaction, last first, so the positions of the ones
 * still to go stay valid. Matches in one block's source are applied to that source together.
 */
export function replaceMatches(tr: Transaction, matches: FindMatch[], options: FindOptions, replacement: string): Transaction {
  const ordered = [...matches].sort((a, b) => b.from - a.from || (b.source?.start ?? 0) - (a.source?.start ?? 0));
  for (let i = 0; i < ordered.length; i++) {
    const match = ordered[i];
    if (!match.source) {
      const value = replacementFor(match, options, replacement);
      if (value) tr.insertText(value, match.from, match.to);
      else tr.delete(match.from, match.to);
      continue;
    }
    const node = tr.doc.nodeAt(match.from);
    let source = String(node?.attrs.source ?? "");
    // Sorted last first within the source too, so each slice leaves earlier offsets alone.
    for (; i < ordered.length && ordered[i].from === match.from && ordered[i].source; i++) {
      const edit = ordered[i];
      const range = edit.source as { start: number; end: number };
      source = source.slice(0, range.start) + replacementFor(edit, options, replacement) + source.slice(range.end);
    }
    i -= 1;
    if (node) tr.setNodeMarkup(match.from, undefined, { ...node.attrs, source });
  }
  return tr;
}

/** The matches grouped by the section they sit in, in document order, each keeping its index in `matches`. */
export function groupBySection(matches: FindMatch[]): { section: string; items: { match: FindMatch; index: number }[] }[] {
  const groups: { section: string; items: { match: FindMatch; index: number }[] }[] = [];
  matches.forEach((match, index) => {
    const last = groups.at(-1);
    if (last && last.section === match.section) last.items.push({ match, index });
    else groups.push({ section: match.section, items: [{ match, index }] });
  });
  return groups;
}

/**
 * Where "the current match" stands after one of `before` matches was replaced and `after` are left. A replacement that still
 * matches (`the` to `THE`, ignoring case) keeps the count, so the next one is one further on; otherwise the next one has
 * moved into the replaced match's place.
 */
export function currentAfterReplace(current: number, before: number, after: number): number {
  if (after === 0) return 0;
  return (after >= before ? current + 1 : current) % after;
}

/** A pattern's compile error in the panel's words: the engine's opening repeats the pattern the author can already see. */
export function patternProblem(error: string): string {
  return error.replace(/^Invalid regular expression: (\/.*\/[a-z]*: )?/, "Not a valid pattern: ");
}
