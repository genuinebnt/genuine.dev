import type { Node } from "@tiptap/pm/model";
import { termOfTitle } from "./assumedTerms";

/** A page the author could link to. */
export type Linkable = { slug: string; title: string };

/** A stretch of text that names a page without linking to it. */
export type Mention = { from: number; to: number; text: string; slug: string; title: string; block: number; blockPos: number };

/** Titles shorter than this are common words as often as they are names. */
const MIN_TITLE_CHARS = 6;
/** More than this in one pass is a wall of suggestions. */
const MAX_MENTIONS = 5;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The words a page is known by: its title, and the term it leads with (`Hazard pointers, drawn` is about hazard pointers).
 * A lead of one word (`Traits, generics and trait objects`) is too common to link on sight.
 */
export function namesOfTitle(title: string): string[] {
  const full = title.trim();
  const lead = termOfTitle(full);
  return [full.length >= MIN_TITLE_CHARS ? full : null, lead && lead !== full && lead.includes(" ") ? lead : null].filter((name): name is string => name !== null);
}

/**
 * Where the text names another page by its title, or the term it leads with, without linking it: the first such place for
 * each page, in document order. Only plain prose counts: code, headings, and text that is already a link or a wikilink
 * never do, and neither does the document's own title. Exact words, whole words, any case; nothing is guessed.
 */
export function unlinkedMentions(doc: Node, pages: Linkable[], ownSlug: string): Mention[] {
  const candidates = pages
    .filter((page) => page.slug !== ownSlug)
    .flatMap((page) => namesOfTitle(page.title).map((name) => ({ page, pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "iu") })));
  const found = new Map<string, Mention>();
  let block = 0;
  doc.forEach((top, offset) => {
    block += 1;
    top.descendants((node, pos) => {
      if (node.type.name === "codeBlock" || node.type.name === "heading") return false;
      if (!node.isText || node.marks.some((mark) => ["link", "wikilink", "code"].includes(mark.type.name))) return true;
      const text = node.text ?? "";
      for (const { page, pattern } of candidates) {
        if (found.has(page.slug)) continue;
        const match = pattern.exec(text);
        if (!match) continue;
        // `pos` is relative to the top-level node; +1 steps over its opening token.
        const from = offset + 1 + pos + match.index;
        found.set(page.slug, { from, to: from + match[0].length, text: match[0], slug: page.slug, title: page.title, block, blockPos: offset });
      }
      return true;
    });
  });
  return [...found.values()].sort((a, b) => a.from - b.from).slice(0, MAX_MENTIONS);
}

/** A phrase the model proposed as the words of a link, placed in the document. */
export type PhraseLink = { from: number; to: number; text: string; slug: string; title: string; why: string };

/** More than this from the model is a wall of suggestions, not a few good ones. */
const MAX_PHRASE_LINKS = 6;

/**
 * Turns the model's answer into links that can be applied. The answer is a JSON array of `{phrase, slug, why}`;
 * a suggestion is kept only when the slug is one of `pages`, the phrase is in plain prose (not code, a heading or an
 * existing link) and is not the document's own page. A phrase the model made up is dropped, and so is a second link
 * to the same page, so the author is shown only what can really be done.
 */
export function placePhraseLinks(doc: Node, answer: string, pages: Linkable[], ownSlug: string): PhraseLink[] {
  const start = answer.indexOf("[");
  const end = answer.lastIndexOf("]");
  if (start < 0 || end < start) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(answer.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const bySlug = new Map(pages.filter((page) => page.slug !== ownSlug).map((page) => [page.slug, page]));
  const placed: PhraseLink[] = [];
  const taken = new Set<string>();
  for (const item of raw) {
    const phrase = typeof item?.phrase === "string" ? item.phrase.trim() : "";
    const page = typeof item?.slug === "string" ? bySlug.get(item.slug) : undefined;
    if (!phrase || !page || taken.has(page.slug)) continue;
    const at = findInProse(doc, phrase);
    if (!at) continue;
    taken.add(page.slug);
    placed.push({ ...at, text: phrase, slug: page.slug, title: page.title, why: typeof item.why === "string" ? item.why.trim() : "" });
  }
  return placed.sort((a, b) => a.from - b.from).slice(0, MAX_PHRASE_LINKS);
}

/** The first place `phrase` appears inside one run of plain prose, whole words, exact case. */
function findInProse(doc: Node, phrase: string): { from: number; to: number } | null {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escape(phrase)}(?![\\p{L}\\p{N}])`, "u");
  let found: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "codeBlock" || node.type.name === "heading") return false;
    if (!node.isText || node.marks.some((mark) => ["link", "wikilink", "code"].includes(mark.type.name))) return true;
    const match = pattern.exec(node.text ?? "");
    if (match) found = { from: pos + match.index, to: pos + match.index + match[0].length };
    return true;
  });
  return found;
}
