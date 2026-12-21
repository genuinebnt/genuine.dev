/**
 * What the selection tooltip offers for each kind of selection (AGENT-PLAN §64.1): text, code, an image, a table or a
 * directive block. Pure functions over a ProseMirror selection and a table of actions, so the choices are tested without
 * an editor.
 */
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type Selection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";

export type SelectionKind = "text" | "code" | "image" | "table" | "directive";

/** The selection as the tooltip sees it: its kind and the range an action works on (a block kind covers the whole block). */
export type SelectionInfo = { kind: SelectionKind; from: number; to: number };

const DIRECTIVE_BLOCKS = new Set(["callout", "aside", "directive", "rawBlock"]);

/** The table node holding `pos`, as the range from before it to after it. */
function tableAround(doc: Node, pos: number): { from: number; to: number } | null {
  const $pos = doc.resolve(pos);
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    if ($pos.node(depth).type.name === "table") return { from: $pos.before(depth), to: $pos.after(depth) };
  }
  return null;
}

/**
 * The kind of a selection, or `null` when it has none worth a tooltip (a caret, or a node with its own controls).
 * A text selection inside a code block is code; inside a table cell it is still text (the cell's words).
 */
export function selectionInfo(doc: Node, selection: Selection): SelectionInfo | null {
  if (selection instanceof NodeSelection) {
    const name = selection.node.type.name;
    if (name === "image") return { kind: "image", from: selection.from, to: selection.to };
    if (name === "table") return { kind: "table", from: selection.from, to: selection.to };
    if (DIRECTIVE_BLOCKS.has(name)) return { kind: "directive", from: selection.from, to: selection.to };
    // The whole fence selected: its text is the selection, not the fence's own brackets.
    if (name === "codeBlock") return { kind: "code", from: selection.from + 1, to: selection.to - 1 };
    return null;
  }
  if (selection instanceof CellSelection) {
    const table = tableAround(doc, selection.from);
    return table && { kind: "table", ...table };
  }
  if (!(selection instanceof TextSelection) || selection.empty) return null;
  const inCode = selection.$from.parent.type.name === "codeBlock";
  return { kind: inCode ? "code" : "text", from: selection.from, to: selection.to };
}

/**
 * A code block's position among the page's runnable blocks, which is what the reader's Run button reports it as
 * (`data-run`), or `null` when the block does not run. Code projects are counted by the renderer, not here.
 */
export function runnableIndex(doc: Node, blockPos: number): number | null {
  const target = doc.nodeAt(blockPos);
  if (!target || target.type.name !== "codeBlock" || target.attrs.runnable !== true) return null;
  let index = 0;
  let found: number | null = null;
  doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name === "codeBlock" && node.attrs.runnable === true) {
      if (pos === blockPos) found = index;
      index += 1;
    }
    return true;
  });
  return found;
}
