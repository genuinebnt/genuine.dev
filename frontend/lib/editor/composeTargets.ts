/**
 * Where the assistant's answer goes, worked out from the document and the caret. Pure functions on a
 * ProseMirror document so the rules (an empty line is replaced, a block is inserted after, a selected
 * block is replaced whole) are tested without an editor.
 */
import type { Node } from "@tiptap/pm/model";
import type { CaretKind } from "./tools";
import type { ComposeTarget } from "../../components/editor/draftMarkdown";

const LISTS = new Set(["bulletList", "orderedList", "taskList"]);
const DIRECTIVES = new Set(["callout", "aside", "directive", "rawBlock"]);

/** The kind of place `pos` is in, which decides what `/ai` offers there. */
export function caretKind(doc: Node, pos: number): CaretKind {
  const $pos = doc.resolve(pos);
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === "codeBlock") return "code";
    if (name === "table") return "table";
    if (LISTS.has(name)) return "list";
    if (DIRECTIVES.has(name)) return "directive";
    if (name === "heading") return "heading";
  }
  const parent = $pos.parent;
  if (parent.type.name === "paragraph") return parent.content.size === 0 ? "empty" : "paragraph";
  return "other";
}

/** The top-level block holding `pos`, as the range from before it to after it. */
export function blockRangeAt(doc: Node, pos: number): { from: number; to: number } | null {
  const $pos = doc.resolve(pos);
  if ($pos.depth < 1) return null;
  return { from: $pos.before(1), to: $pos.after(1) };
}

/** An empty line is replaced by the answer; anywhere else the answer goes in after the block. */
export function insertTargetAt(doc: Node, pos: number): ComposeTarget {
  const block = blockRangeAt(doc, pos);
  if (!block) return { mode: "insert", from: pos, to: pos };
  const node = doc.nodeAt(block.from);
  const emptyLine = node?.type.name === "paragraph" && node.content.size === 0;
  return emptyLine ? { mode: "insert", from: block.from, to: block.to } : { mode: "insert", from: block.to, to: block.to };
}

/** The whole block under the caret, to be replaced by the answer. */
export function blockTargetAt(doc: Node, pos: number): ComposeTarget {
  const block = blockRangeAt(doc, pos);
  return block ? { mode: "replace", ...block } : { mode: "insert", from: pos, to: pos };
}

/** The section `pos` is in: from its heading to the next heading at the same level or above, as whole top-level blocks. Before any heading it is the opening. */
export function sectionAround(doc: Node, pos: number): { from: number; to: number; heading: string } {
  const index = doc.resolve(pos).index(0);
  let start = -1;
  let level = 0;
  for (let i = index; i >= 0; i -= 1) {
    const node = doc.child(i);
    if (node.type.name === "heading") {
      start = i;
      level = Number(node.attrs.level);
      break;
    }
  }
  let end = doc.childCount;
  for (let i = Math.max(start, index) + 1; i < doc.childCount; i += 1) {
    const node = doc.child(i);
    if (node.type.name === "heading" && Number(node.attrs.level) <= (level || 6)) {
      end = i;
      break;
    }
  }
  const first = Math.max(start, 0);
  let from = 0;
  for (let i = 0; i < first; i += 1) from += doc.child(i).nodeSize;
  let to = from;
  for (let i = first; i < end; i += 1) to += doc.child(i).nodeSize;
  return { from, to, heading: start >= 0 ? doc.child(start).textContent : "the opening" };
}
