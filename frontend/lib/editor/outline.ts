/**
 * The document's outline: one entry per top-level block, as the Outline panel lists them.
 */

import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { describeBlock } from "./blocks";

export type OutlineEntry = {
  /** Where the block starts, for jumping to it. */
  pos: number;
  code: string;
  label: string;
  detail: string;
  /** Headings sit at the left edge; everything else is indented under them. */
  heading: boolean;
  /** 1 to 6 for a heading, 0 for any other block. */
  level: number;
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
      level: node.type.name === "heading" ? (node.attrs.level as number) : 0,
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

/** A heading's section: the heading and every block after it up to the next heading of its level or higher, so deeper headings travel with it. */
export type Section = { from: number; to: number; level: number; blocks: number };

type TopBlock = { pos: number; size: number; level: number };

function topBlocks(doc: Node): TopBlock[] {
  const blocks: TopBlock[] = [];
  doc.forEach((node, pos) => blocks.push({ pos, size: node.nodeSize, level: node.type.name === "heading" ? (node.attrs.level as number) : 0 }));
  return blocks;
}

/** The section the heading at `headingPos` opens, or null when that position is not a heading. */
export function sectionAt(doc: Node, headingPos: number): Section | null {
  const blocks = topBlocks(doc);
  const start = blocks.findIndex((block) => block.pos === headingPos);
  if (start < 0 || blocks[start].level === 0) return null;
  const { level } = blocks[start];
  let end = start + 1;
  while (end < blocks.length && (blocks[end].level === 0 || blocks[end].level > level)) end++;
  const last = blocks[end - 1];
  return { from: headingPos, to: last.pos + last.size, level, blocks: end - start };
}

/** Where a section may be dropped: in front of any heading outside it, or at the end of the document. */
export function dropSlots(doc: Node, section: Section): number[] {
  const slots = topBlocks(doc)
    .filter((block) => block.level > 0 && (block.pos < section.from || block.pos >= section.to))
    .map((block) => block.pos);
  return [...slots, doc.content.size];
}

/** The slot that moves a section past the neighbour of its own level, up or down; null at the edge or where a parent heading is in the way. */
export function neighbourSlot(doc: Node, section: Section, direction: "up" | "down"): number | null {
  const blocks = topBlocks(doc);
  if (direction === "up") {
    for (let at = blocks.findIndex((block) => block.pos === section.from) - 1; at >= 0; at--) {
      const { level, pos } = blocks[at];
      if (level === 0 || level > section.level) continue;
      return level === section.level ? pos : null;
    }
    return null;
  }
  const next = blocks.find((block) => block.pos === section.to);
  if (!next || next.level !== section.level) return null;
  return sectionAt(doc, next.pos)?.to ?? null;
}

/** Moves the section to `slot` in one step, so a single undo puts it back. */
export function moveSection(tr: Transaction, section: Section, slot: number): Transaction {
  if (slot >= section.from && slot <= section.to) return tr;
  const moved = tr.doc.slice(section.from, section.to);
  const target = slot > section.to ? slot - (section.to - section.from) : slot;
  return tr.delete(section.from, section.to).insert(target, moved.content);
}
