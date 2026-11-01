/**
 * The document's outline: one entry per top-level block, as the Outline panel lists them.
 */

import type { Node } from "@tiptap/pm/model";
import { describeBlock } from "./blocks";

export type OutlineEntry = {
  /** Where the block starts, for jumping to it. */
  pos: number;
  code: string;
  label: string;
  detail: string;
  /** Headings sit at the left edge; everything else is indented under them. */
  heading: boolean;
  /** A problem worth flagging in the list, e.g. an image with no alt text. */
  problem: boolean;
};

export function outlineOf(doc: Node): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name === "paragraph" && node.content.size === 0) return;
    const { code, label, detail } = describeBlock(node);
    entries.push({
      pos: offset,
      code,
      label,
      detail,
      heading: node.type.name === "heading",
      problem: detail === "no alt",
    });
  });
  return entries;
}

/** The outline entry the selection is in: the last one starting at or before it. */
export function currentEntry(entries: OutlineEntry[], selection: number): OutlineEntry | null {
  let current: OutlineEntry | null = null;
  for (const entry of entries) {
    if (entry.pos > selection) break;
    current = entry;
  }
  return current;
}
