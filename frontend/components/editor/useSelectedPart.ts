import { useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { selectedPart, type SelectedPart } from "../../lib/editor/selectedPart";

/** The words the author has selected and how long they take to read; `null` while nothing is. */
export function useSelectedPart(editor: Editor | null, readingMinutes: number): SelectedPart | null {
  return useEditorState({ editor, selector: ({ editor: shown }) => shown && selectedPart(shown.state, readingMinutes) });
}
