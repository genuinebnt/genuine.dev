import type { Editor } from "@tiptap/react";

/** tiptap-markdown storage is added by the Markdown extension at runtime.
 *  Lives outside `RichEditor.tsx` so components that need it (e.g. `Toolbar.tsx`,
 *  for whole-document AI actions) can import it without a circular import back
 *  through the component that renders them. */
export function editorMarkdown(editor: Editor): string {
  return (editor.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}
