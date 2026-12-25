import { runAction } from "../../lib/actions/registry";
import { isDrawing } from "../../lib/editor/isDrawing";
import { useHeldRange } from "./useHeldRange";
import type { EditorSession } from "./useEditorSession";

/**
 * Inserts a card's Markdown at the place the card was opened for, as one undo step, wherever the author's edits have moved that
 * place since. Says where it went, or null once the block it belonged to is gone.
 * With `to` it takes the place of what is there: an empty line it was asked for on.
 */
export function useInsertAt(session: EditorSession, position: number, to: number = position): (markdown: string) => { at: number } | null {
  const { editor } = session;
  const place = useHeldRange(editor, position, to);
  return (markdown) => {
    if (!editor) return null;
    const { from, to: end, changed } = place();
    if (changed) {
      session.notify({ icon: "alert", tone: "var(--warn)", text: "The block this was for is gone", detail: "run the tool again where you want it" });
      return null;
    }
    const size = editor.state.doc.content.size;
    const range = { from: Math.min(from, size), to: Math.min(end, size) };
    return runAction("editor.putIn", { ...range, markdown }).ok ? { at: range.from } : null;
  };
}

/** The same for something drawn, which is left ready to be asked about: its box is open under it, on a part or on all of it. */
export function useInsertDrawing(session: EditorSession, position: number, to?: number): (markdown: string) => boolean {
  const { editor } = session;
  const insertAt = useInsertAt(session, position, to);
  return (markdown) => {
    const placed = insertAt(markdown);
    if (!placed || !editor) return false;
    editor.storage.bridge.uncoverPage();
    const node = editor.state.doc.nodeAt(placed.at);
    if (node && isDrawing(node)) runAction("editor.askBlock", { pos: placed.at });
    return true;
  };
}
