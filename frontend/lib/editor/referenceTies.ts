import type { Node } from "@tiptap/pm/model";
import { anchorFor, foldSpaces, locateQuote, type TextQuote } from "../textQuote";

/**
 * Tying a reference to the sentence it supports (AGENT-PLAN §65.1, R3), seen from the editor: the draft's
 * blocks as plain text, whether an anchor is still in them, and an anchor made from a selection or a quote.
 * "¶ n" is the n-th top-level block of the draft, as in the other cards.
 */

/** Each top-level block's text, in order. */
export function draftBlockTexts(doc: Node): string[] {
  const blocks: string[] = [];
  doc.forEach((block) => blocks.push(block.textBetween(0, block.content.size, "\n", "\n")));
  return blocks;
}

/** The draft's prose blocks as the references search is told about them: numbered as ¶, code and empty blocks left out. */
export function draftParagraphs(doc: Node): { n: number; text: string }[] {
  const blocks: { n: number; text: string }[] = [];
  doc.forEach((block, _offset, index) => {
    if (block.type.name === "codeBlock") return;
    const text = block.textBetween(0, block.content.size, "\n", "\n").trim();
    if (text) blocks.push({ n: index + 1, text });
  });
  return blocks;
}

export type TieState = { state: "found"; paragraph: number } | { state: "gone" };

/** Where an anchor is in the draft now, or that its words are no longer there. */
export function tieState(blocks: string[], cite: TextQuote): TieState {
  const found = locateQuote(blocks, cite);
  return found ? { state: "found", paragraph: found.block + 1 } : { state: "gone" };
}

/** The anchor for a selection inside one block, with that block's ¶ number; `null` across blocks or when empty. */
export function tieFromSelection(doc: Node, from: number, to: number): { cite: TextQuote; paragraph: number } | null {
  if (from >= to) return null;
  const start = doc.resolve(from);
  const end = doc.resolve(to);
  if (start.depth === 0 || start.index(0) !== end.index(0)) return null;
  const block = start.node(1);
  const blockStart = start.start(1);
  const text = block.textBetween(0, block.content.size, "\n", "\n");
  const before = block.textBetween(0, from - blockStart, "\n", "\n").length;
  const inside = block.textBetween(from - blockStart, to - blockStart, "\n", "\n");
  const cite = anchorFor(text, before, before + inside.length);
  return cite ? { cite, paragraph: start.index(0) + 1 } : null;
}

/** The anchor for `quote` in block `paragraph` (1-based), or `null` when that block does not contain it verbatim. */
export function tieFromQuote(blocks: string[], paragraph: number, quote: string): TextQuote | null {
  const text = blocks[paragraph - 1];
  if (text === undefined) return null;
  const wanted = foldSpaces(quote).text;
  const { text: folded } = foldSpaces(text);
  const at = folded.indexOf(wanted);
  if (!wanted || at < 0) return null;
  // The anchor is made over the folded text, whose offsets are its own.
  return anchorFor(folded, at, at + wanted.length);
}
