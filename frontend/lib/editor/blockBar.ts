/**
 * Which block gets the bar above it, and what its actions work on. One bar for every kind of block: a block selected
 * whole, a container block with the cursor in it, or selected table cells. Selected words belong to the selection's own
 * tooltip, so they get none.
 */
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type EditorState } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { soleImage } from "./blocks";
import type { SelectionKind } from "./selectionActions";

export type BarTarget = {
  /** Where the top-level block starts. */
  pos: number;
  node: Node;
  what: SelectionKind;
  /** What the assistant is asked about: the block, the image in it, or the code inside its fence. */
  from: number;
  to: number;
};

/** Blocks edited as a whole, so a cursor inside one is a cursor on the block. */
export const CONTAINER_BLOCKS = new Set(["callout", "aside", "codeBlock", "table", "directive", "rawBlock"]);

const DIRECTIVES = new Set(["callout", "aside", "directive", "rawBlock"]);

export function barTarget(state: EditorState): BarTarget | null {
  const { doc, selection } = state;
  if (doc.childCount === 0) return null;
  const index = Math.min(doc.resolve(selection.from).index(0), doc.childCount - 1);
  const pos = doc.resolve(selection.from).posAtIndex(index, 0);
  const node = doc.child(index);
  const whole = { pos, node, from: pos, to: pos + node.nodeSize };

  if (selection instanceof NodeSelection && selection.node.type.name === "image") {
    return { pos, node, what: "image", from: selection.from, to: selection.to };
  }
  const selectedWhole = selection instanceof NodeSelection && selection.from === pos;
  const insideContainer = selection instanceof TextSelection && selection.empty && CONTAINER_BLOCKS.has(node.type.name);
  const cells = selection instanceof CellSelection;
  if (!selectedWhole && !insideContainer && !cells) return null;

  const image = soleImage(node);
  if (image) return { pos, node, what: "image", from: pos + 1, to: pos + 1 + image.nodeSize };
  if (node.type.name === "table") return { ...whole, what: "table" };
  if (node.type.name === "codeBlock") return { ...whole, what: "code", from: pos + 1, to: pos + node.nodeSize - 1 };
  return { ...whole, what: DIRECTIVES.has(node.type.name) ? "directive" : "text" };
}
