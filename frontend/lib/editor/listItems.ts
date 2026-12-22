/** Moving and copying one item of a list, with whatever is nested under it, where whole-block editing takes the list. */
import type { ResolvedPos } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

const ITEMS = new Set(["listItem", "taskItem"]);

/** How deep the innermost list item around `$pos` is, or `null` outside a list. */
export function itemDepth($pos: ResolvedPos): number | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) if (ITEMS.has($pos.node(depth).type.name)) return depth;
  return null;
}

/** The list item the caret or the selected words are in, when its list has others to move among. */
function currentItem({ selection }: Pick<EditorState, "selection">) {
  if (!(selection instanceof TextSelection)) return null;
  const { $from, $to } = selection;
  const depth = itemDepth($from);
  if (depth === null || $to.depth < depth || $to.before(depth) !== $from.before(depth)) return null;
  const list = $from.node(depth - 1);
  return { node: $from.node(depth), from: $from.before(depth), to: $from.after(depth), index: $from.index(depth - 1), list };
}

/** Selects the words again after their item went `by` positions along. */
const keepSelection = (tr: Transaction, { anchor, head }: { anchor: number; head: number }, by: number) => tr.setSelection(TextSelection.create(tr.doc, anchor + by, head + by));

/**
 * Swaps the item with the one before or after it. Returns whether the key was the list's: at either end the item stays,
 * and an only item is left to the caller, for which moving it is moving the list.
 */
export function moveItem(state: EditorState, tr: Transaction, direction: -1 | 1): boolean {
  const item = currentItem(state);
  if (!item || item.list.childCount < 2) return false;
  const target = item.index + direction;
  if (target < 0 || target >= item.list.childCount) return true;
  const by = direction * item.list.child(target).nodeSize;
  tr.delete(item.from, item.to).insert(item.from + by, item.node);
  keepSelection(tr, state.selection, by);
  return true;
}

/** Copies the item below itself and moves on to the copy. */
export function duplicateItem(state: EditorState, tr: Transaction): boolean {
  const item = currentItem(state);
  if (!item) return false;
  tr.insert(item.to, item.node);
  keepSelection(tr, state.selection, item.node.nodeSize);
  return true;
}
