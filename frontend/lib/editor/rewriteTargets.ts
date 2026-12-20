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
