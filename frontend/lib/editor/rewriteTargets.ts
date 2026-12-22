import type { Node as ProseNode } from "@tiptap/pm/model";

/** One stretch of text a rewrite replaces: inline content inside a single text block. */
export type RewriteTarget = { from: number; to: number };

/** More blocks than this in one ask would be a wall of cards; the author is told to select fewer. */
export const MAX_REWRITE_BLOCKS = 12;

export type RewriteTargets = { targets: RewriteTarget[]; tooMany: boolean };

/** Block kinds whose text reads as prose; code, tables and directives are left alone. */
const PROSE_BLOCKS = new Set(["paragraph", "heading"]);

/**
 * The ranges a selection asks to rewrite. A selection inside one block is rewritten exactly as selected
 * (a few words stay a few words). A selection across blocks becomes one target per prose block it touches,
 * each covering that block's whole text, so every block gets its own diff.
 */
export function rewriteTargets(doc: ProseNode, from: number, to: number): RewriteTargets {
  const $from = doc.resolve(from);
  // Inside one text block the selection is rewritten as selected. A select-all sits between blocks, in the document itself.
  if ($from.sameParent(doc.resolve(to)) && $from.parent.isTextblock) {
    return { targets: $from.parent.type.name !== "codeBlock" ? [{ from, to }] : [], tooMany: false };
  }
  const targets: RewriteTarget[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    if (PROSE_BLOCKS.has(node.type.name) && node.textContent.trim()) targets.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
    return false;
  });
  return { targets: targets.slice(0, MAX_REWRITE_BLOCKS), tooMany: targets.length > MAX_REWRITE_BLOCKS };
}

/** The words of a range as a quote holds them: a block kept as source (a directive) is quoted by its source. */
export function quoteOf(doc: ProseNode, from: number, to: number): string {
  return doc.textBetween(from, to, "\n", (leaf) => String(leaf.attrs.source ?? leaf.type.spec.leafText?.(leaf) ?? ""));
}

/**
 * Where `quote` is now. The range it was taken from is used while it still reads the same; otherwise the one text block that
 * holds it (in one piece) is searched for, and a quote that is gone or found twice is not located, so a fix is never aimed at
 * the wrong words.
 */
export function locateQuote(doc: ProseNode, quote: string, at: RewriteTarget): RewriteTarget | null {
  if (at.to <= doc.content.size && quoteOf(doc, at.from, at.to) === quote) return at;
  if (!quote || quote.includes("\n")) return null;
  const found: RewriteTarget[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const offset = node.textContent.indexOf(quote);
    if (offset >= 0 && node.textContent.indexOf(quote, offset + 1) < 0) found.push({ from: pos + 1 + offset, to: pos + 1 + offset + quote.length });
    return false;
  });
  return found.length === 1 ? found[0] : null;
}
