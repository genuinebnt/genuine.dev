import type { EditorSession } from "./useEditorSession";

/** Inserts Markdown at `position` (clamped to the document) through the site renderer, as one undo step; says whether it was inserted. */
export function insertMarkdownAt(session: EditorSession, markdown: string, position: number): boolean {
  const { editor, renderer } = session;
  if (!editor) return false;
  return editor
    .chain()
    .focus()
    .insertContentAt(Math.min(position, editor.state.doc.content.size), renderer.parse(markdown).content ?? [])
    .run();
}
