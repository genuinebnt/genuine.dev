import { TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Takes over the cursor the browser shows. The editor hears of a click's new cursor a moment after the click, so a
 * shortcut pressed right behind it would still act on the old place.
 */
export function catchUpWithCursor(view: EditorView) {
  const { selection, doc } = view.state;
  const shown = view.dom.ownerDocument.getSelection();
  if (!(selection instanceof TextSelection) || !shown?.anchorNode || !shown.focusNode) return;
  if (!view.dom.contains(shown.anchorNode) || !view.dom.contains(shown.focusNode)) return;
  const at = (node: Node, offset: number) => doc.resolve(view.posAtDOM(node, offset));
  const now = TextSelection.between(at(shown.anchorNode, shown.anchorOffset), at(shown.focusNode, shown.focusOffset));
  if (!now.eq(selection)) view.dispatch(view.state.tr.setSelection(now));
}
