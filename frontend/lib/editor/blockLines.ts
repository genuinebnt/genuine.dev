import type { Node } from "@tiptap/pm/model";

/**
 * The top-level block of the document that holds a line of its Markdown, as the range from before it to after it.
 * The renderer and its linter speak in Markdown lines; the editor speaks in positions, and this is the bridge.
 * Each block is serialised on its own and looked for, in order, in the whole text; a block the codec rewrote
 * so it no longer appears verbatim ends the search, so a wrong block is never returned.
 */
export function blockAtLine(doc: Node, markdown: string, line: number, serialize: (block: Node) => string): { from: number; to: number } | null {
  let cursor = 0;
  let offset = 0;
  for (let index = 0; index < doc.childCount; index += 1) {
    const block = doc.child(index);
    const source = serialize(block).trim();
    const found = source ? markdown.indexOf(source, cursor) : -1;
    if (found < 0) return null;
    const first = markdown.slice(0, found).split("\n").length;
    const last = first + source.split("\n").length - 1;
    if (line >= first && line <= last) return { from: offset, to: offset + block.nodeSize };
    cursor = found + source.length;
    offset += block.nodeSize;
  }
  return null;
}
