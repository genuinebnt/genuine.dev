import { kindOf } from "../../lib/editor/blockKinds";
import { kindAsked } from "../../lib/editor/kindAsked";
import { blockSpan } from "./applyAnswer";
import { markdownBetween } from "./useComposer";
import type { EditorSession } from "./useEditorSession";

/** Has the block in `from`–`to` written as another kind when that is what was typed; `false` leaves the words to be answered as they are. */
export function askForKind({ editor, renderer, composer }: EditorSession, { from, to }: { from: number; to: number }, typed: string): boolean {
  if (!editor) return false;
  const { doc } = editor.state;
  const [start, end] = blockSpan(doc, { mode: "replace", from, to });
  const isOne = doc.nodeAt(start)?.nodeSize === end - start;
  const wanted = kindAsked(typed, isOne ? kindOf(markdownBetween(doc, renderer, start, end)) : null);
  if (wanted) void composer.run(typed, { mode: "replace", from: start, to: end }, { keepsWords: true, block: wanted.to, bare: wanted.bare });
  return wanted !== null;
}
