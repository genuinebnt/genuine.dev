import { useHeldRange } from "./useHeldRange";
import type { EditorSession } from "./useEditorSession";

/**
 * Inserts a card's Markdown at the place the card was opened for, as one undo step, wherever the author's edits have moved that
 * place since. Says whether it was inserted: it is not once the block it belonged to is gone.
 */
export function useInsertAt(session: EditorSession, position: number): (markdown: string) => boolean {
  const { editor, renderer } = session;
  const place = useHeldRange(editor, position);
  return (markdown) => {
    if (!editor) return false;
    const { from, changed } = place();
    if (changed) {
      session.notify({ icon: "!", tone: "var(--warn)", text: "The block this was for is gone", detail: "run the tool again where you want it" });
      return false;
    }
    return editor.chain().focus().insertContentAt(Math.min(from, editor.state.doc.content.size), renderer.parse(markdown).content ?? []).run();
  };
}
