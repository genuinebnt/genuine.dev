/**
 * The draft as the presence layer reads it: its top-level blocks, the text of each with the document position of every
 * character, and the block a passage of Markdown is in.
 */
import type { JSONContent } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { diffWords, type DiffOp } from "../../editor/wordDiff";
import type { Block } from "./diff";

/** A block's text and where each character of it is; -1 marks the break between two inner blocks. */
export function textMap(node: ProseNode, pos: number): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  const breakLine = () => {
    if (text && !text.endsWith("\n")) {
      text += "\n";
      at.push(-1);
    }
  };
  if (node.isText) return { text: node.text ?? "", at: [...(node.text ?? "")].map((_, index) => pos + index) };
  node.descendants((child, offset) => {
    if (child.isText) {
      const words = child.text ?? "";
      text += words;
      for (let index = 0; index < words.length; index += 1) at.push(pos + 1 + offset + index);
    } else if (child.isTextblock) breakLine();
    return true;
  });
  return { text, at };
}

export type Placed = Block & { from: number; to: number; node: ProseNode };

export function blocksOf(doc: ProseNode): Placed[] {
  const blocks: Placed[] = [];
  doc.forEach((node, pos) => {
    blocks.push({ key: JSON.stringify(node.toJSON()), type: node.type.name, text: textMap(node, pos).text, from: pos, to: pos + node.nodeSize, node });
  });
  return blocks;
}

/** The heading a block sits under, or its own words when it is one. */
export function headingOf(blocks: Placed[], index: number): string | undefined {
  for (let at = index; at >= 0; at -= 1) if (blocks[at]?.type === "heading") return blocks[at].text;
  return undefined;
}

const textOf = (content: JSONContent): string => content.text ?? (content.content ?? []).map(textOf).join(content.type === "paragraph" || content.type === "heading" ? "" : "\n");

/** The plain text of each block of some Markdown, as the renderer reads it. */
export const plainBlocks = (parsed: JSONContent): string[] => (parsed.content ?? []).map((block) => textOf(block).trim()).filter(Boolean);

/** The blocks that hold a passage: from the one with its first words to the one with its last. */
export function findPassage(blocks: Placed[], parts: string[]): { first: number; last: number } | null {
  if (parts.length === 0) return null;
  const lines = (part: string) => part.split("\n").filter(Boolean);
  const head = lines(parts[0])[0];
  const tail = lines(parts[parts.length - 1]).at(-1);
  const first = blocks.findIndex((block) => head !== undefined && block.text.includes(head));
  if (first < 0) return null;
  const after = tail === undefined ? -1 : blocks.findIndex((block, index) => index >= first && block.text.includes(tail));
  return { first, last: after < 0 ? first : after };
}

/**
 * A rewrite as word changes over one block's own text, when the block is plain text the passage can be swapped in; `null`
 * when it can only be shown as old and new.
 */
export function wordsChanged(node: ProseNode, quote: string[], replacement: string[]): DiffOp[] | null {
  if (quote.length !== 1 || replacement.length > 1 || !node.isTextblock) return null;
  let plain = true;
  node.forEach((child) => (plain &&= child.isText));
  const before = node.textContent;
  if (!plain || !before.includes(quote[0])) return null;
  return diffWords(before, before.replace(quote[0], () => replacement[0] ?? ""));
}
