import type { Node } from "@tiptap/pm/model";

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
 * Where the text names another page by its title without linking it: the first such place for each page, in
 * document order. Only plain prose counts: code, headings, and text that is already a link or a wikilink never do,
 * and neither does the document's own title. Exact words, whole words, any case; nothing is guessed.
 */
export function unlinkedMentions(doc: Node, pages: Linkable[], ownSlug: string): Mention[] {
  const candidates = pages
    .filter((page) => page.slug !== ownSlug && page.title.trim().length >= MIN_TITLE_CHARS)
    .map((page) => ({ page, pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(page.title.trim())}(?![\\p{L}\\p{N}])`, "iu") }));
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
