import type { Node } from "@tiptap/pm/model";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";

/** Parts of the draft as Markdown, for a model to read. */

/** Where an answer goes. A range with `from === to` inserts; a wider one replaces what it covers. */
export type ComposeTarget = { mode: "insert" | "replace"; from: number; to: number };

/** How many top-level blocks on each side of the caret the model is shown. */
const NEIGHBOURS = 2;

/** The Markdown of the blocks in `from`–`to`, or their text when the slice will not serialise. */
export function markdownBetween(doc: Node, renderer: MarkdownRenderer, from: number, to: number): string {
  if (to <= from) return "";
  try {
    return renderer.serialize(doc.cut(from, to)).trim();
  } catch {
    return doc.textBetween(from, to, "\n\n");
  }
}

/** The blocks around `pos`: a few above and a few below, as Markdown. */
export function blocksAround(doc: Node, renderer: MarkdownRenderer, from: number, to: number): { before: string; after: string } {
  const index = (pos: number) => doc.resolve(Math.min(Math.max(pos, 0), doc.content.size)).index(0);
  const offsetOf = (i: number) => {
    let offset = 0;
    for (let n = 0; n < i && n < doc.childCount; n += 1) offset += doc.child(n).nodeSize;
    return offset;
  };
  const first = index(from);
  const last = to > from ? index(to - 1) : first;
  const beforeFrom = offsetOf(Math.max(0, first - NEIGHBOURS));
  const beforeTo = offsetOf(first);
  const afterFrom = offsetOf(Math.min(doc.childCount, last + 1));
  const afterTo = offsetOf(Math.min(doc.childCount, last + 1 + NEIGHBOURS));
  return { before: markdownBetween(doc, renderer, beforeFrom, beforeTo), after: markdownBetween(doc, renderer, afterFrom, afterTo) };
}
