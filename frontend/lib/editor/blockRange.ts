/**
 * Several whole blocks selected together. Blocks are stacked in one column, so what a rectangle touches is always a run
 * of neighbours, held as one selection: copy, cut, delete, drag and undo then work on it as they do on any other.
 */
import type { Node } from "@tiptap/pm/model";
import type { EditorState, Selection } from "@tiptap/pm/state";
import { NodeRangeSelection } from "@tiptap/extension-node-range";

/** A run of top-level blocks: the first and last index, and the document range they cover. */
export type BlockRun = { first: number; last: number; from: number; to: number };

export type Box = { left: number; top: number; right: number; bottom: number };

function runOf(doc: Node, first: number, last: number): BlockRun {
  let from = 0;
  for (let i = 0; i < first; i += 1) from += doc.child(i).nodeSize;
  let to = from;
  for (let i = first; i <= last; i += 1) to += doc.child(i).nodeSize;
  return { first, last, from, to };
}

/** The selection covering the blocks from index `first` to index `last`. */
export function selectBlocks(doc: Node, first: number, last: number): NodeRangeSelection {
  const { from, to } = runOf(doc, first, last);
  return NodeRangeSelection.create(doc, from, to, 0);
}

/** The blocks a block selection covers, or `null` when the selection is a caret, words, or one block picked as a node. */
export function blockRunOf(selection: Selection): BlockRun | null {
  if (!(selection instanceof NodeRangeSelection)) return null;
  const doc = selection.$from.node(0);
  return runOf(doc, selection.$from.index(0), doc.resolve(selection.to).index(0) - 1);
}

/** Whether the block starting at `pos` is one of the blocks selected together. */
export function holdsBlock(selection: Selection, pos: number): boolean {
  const run = blockRunOf(selection);
  return run !== null && pos >= run.from && pos < run.to;
}

/** The blocks an action on "the block" works on: every block of a block selection, else the one the selection starts in. */
export function targetBlocks({ doc, selection }: Pick<EditorState, "doc" | "selection">): BlockRun | null {
  if (doc.childCount === 0) return null;
  const run = blockRunOf(selection);
  if (run) return run;
  const index = Math.min(selection.$from.index(0), doc.childCount - 1);
  return runOf(doc, index, index);
}

/** Where each block of a run starts and ends. */
export function blocksIn(doc: Node, run: BlockRun): { from: number; to: number }[] {
  let at = run.from;
  return Array.from({ length: run.last - run.first + 1 }, (_, i) => {
    const from = at;
    at += doc.child(run.first + i).nodeSize;
    return { from, to: at };
  });
}

/** The rectangle between two corners, whichever way it was drawn. */
export function boxBetween(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
}

/** The first and last of `blocks` that `box` touches, or `null` when it touches none. */
export function blocksTouched(box: Box, blocks: readonly Box[]): { first: number; last: number } | null {
  const touches = (block: Box) => block.left < box.right && block.right > box.left && block.top < box.bottom && block.bottom > box.top;
  const first = blocks.findIndex(touches);
  return first === -1 ? null : { first, last: blocks.findLastIndex(touches) };
}
