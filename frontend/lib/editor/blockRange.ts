/**
 * Several whole blocks selected together. Blocks are stacked in one column, so what a rectangle touches is always a run
 * of neighbours, held as one selection: copy, cut, delete, drag and undo then work on it as they do on any other.
 */
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, type EditorState, type Selection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { NodeRangeSelection } from "@tiptap/extension-node-range";
import { plural } from "../plural";

/** The first and last index of neighbouring top-level blocks. */
export type Reach = { first: number; last: number };
/** A run of top-level blocks: the first and last index, and the document range they cover. */
export type BlockRun = Reach & { from: number; to: number };

export const countOf = (run: BlockRun): number => run.last - run.first + 1;
export const blocksLabel = (count: number): string => plural(count, "block");

export type Box = { left: number; top: number; right: number; bottom: number };

function runOf(doc: Node, first: number, last: number): BlockRun {
  let from = 0;
  for (let i = 0; i < first; i += 1) from += doc.child(i).nodeSize;
  let to = from;
  for (let i = first; i <= last; i += 1) to += doc.child(i).nodeSize;
  return { first, last, from, to };
}

/** The selection covering the blocks between two indexes. It grows from the first one named, so naming the lower block first makes it grow upwards. */
export function selectBlocks(doc: Node, anchor: number, head: number): NodeRangeSelection {
  const { from, to } = runOf(doc, Math.min(anchor, head), Math.max(anchor, head));
  return head < anchor ? NodeRangeSelection.create(doc, to, from, 0) : NodeRangeSelection.create(doc, from, to, 0);
}

/** The blocks a block selection covers, or `null` when the selection is a caret, words, or one block picked as a node. */
export function blockRunOf(selection: Selection): BlockRun | null {
  if (!(selection instanceof NodeRangeSelection)) return null;
  const doc = selection.$from.node(0);
  return runOf(doc, selection.$from.index(0), doc.resolve(selection.to).index(0) - 1);
}

/**
 * The block selection an arrow key moves to: the neighbour of the end that moves, on its own, or with `extend` everything
 * between it and the block the selection grew from. `null` when nothing is selected as a block, or there is no neighbour.
 */
export function stepBlocks(selection: Selection, direction: -1 | 1, extend: boolean): NodeRangeSelection | null {
  const doc = selection.$from.node(0);
  const run = wholeBlocks(selection);
  if (!run) return null;
  const upwards = selection instanceof NodeRangeSelection && selection.isBackwards;
  const [anchor, head] = upwards ? [run.last, run.first] : [run.first, run.last];
  const next = (extend ? head : direction === -1 ? run.first : run.last) + direction;
  if (next < 0 || next >= doc.childCount) return null;
  return selectBlocks(doc, extend ? anchor : next, next);
}

/** The blocks selected whole: a block selection, or one top-level block picked as a node. */
export function wholeBlocks(selection: Selection): BlockRun | null {
  if (selection instanceof NodeSelection && selection.$from.depth === 0) {
    const index = selection.$from.index(0);
    return runOf(selection.$from.node(0), index, index);
  }
  return blockRunOf(selection);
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

/**
 * The blocks selected after a tap on the one at `index`: a tap outside reaches to it, a tap on a selected one lets go of it.
 * A selection is always neighbours, so letting go of one in the middle lets go of those after it too. `null` is none left.
 */
export function tapBlock({ first, last }: Reach, index: number): Reach | null {
  if (index < first) return { first: index, last };
  if (index > last) return { first, last: index };
  if (first === last) return null;
  return index === first ? { first: first + 1, last } : { first, last: index - 1 };
}

/** Where each top-level block is drawn, in the window. */
export function blockBoxes(view: EditorView): Box[] {
  const boxes: Box[] = [];
  view.state.doc.forEach((_, pos) => {
    const dom = view.nodeDOM(pos);
    boxes.push(dom instanceof HTMLElement ? dom.getBoundingClientRect() : { left: 0, top: 0, right: 0, bottom: 0 });
  });
  return boxes;
}

/** The block to start selecting from: the caret's, unless it is scrolled away; then the first one that starts on screen. */
export function blockOnScreen(view: EditorView): number {
  const screen = (view.dom.closest(".ed-scroll") ?? document.documentElement).getBoundingClientRect();
  const boxes = blockBoxes(view);
  const shows = (box: Box) => box.bottom > screen.top && box.top < screen.bottom;
  const caret = targetBlocks(view.state)?.first ?? 0;
  if (view.hasFocus() && shows(boxes[caret])) return caret;
  const starts = boxes.findIndex((box) => box.top >= screen.top && box.top < screen.bottom);
  return starts !== -1 ? starts : Math.max(0, boxes.findIndex(shows));
}

/** The rectangle between two corners, whichever way it was drawn. */
export function boxBetween(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
}

/** The first and last of `blocks` that `box` touches, reaching to the blocks of `keep` as well, or `null` when that is none. */
export function blocksReached(box: Box, blocks: readonly Box[], keep: Reach | null): Reach | null {
  const touches = (block: Box) => block.left < box.right && block.right > box.left && block.top < box.bottom && block.bottom > box.top;
  const first = blocks.findIndex(touches);
  if (first === -1) return keep;
  const last = blocks.findLastIndex(touches);
  return keep ? { first: Math.min(first, keep.first), last: Math.max(last, keep.last) } : { first, last };
}
