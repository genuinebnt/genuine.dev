import { attachSelection } from "../../lib/agent/attached";
import { openAssistant } from "../../lib/agent/dock";
import { selectionLabel } from "../../lib/agent/editorContext";
import { locateQuote, quoteOf } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import type { EditorSession } from "./useEditorSession";

/**
 * "Ask about this" (S3), the same from the desktop bar and the phone sheet: the selection is attached to the assistant
 * panel as a quote that goes with each question, and a fix the answer suggests is asked for in the box under the text.
 */
export function askAboutSelection(session: EditorSession, kind: SelectionKind, range: { from: number; to: number }, asked: string): void {
  const { editor } = session;
  if (!editor) return;
  const quote = quoteOf(editor.state.doc, range.from, range.to);
  attachSelection({
    quote,
    label: selectionLabel(editor.state.doc.resolve(range.from).index(0) + 1, quote),
    document: session.fields.title,
    outside: session.holdsForeignWords(),
    suggestFix: (answer) => {
      const found = locateQuote(editor.state.doc, quote, range);
      if (!found) return session.notify({ icon: "alert", tone: "var(--warn)", text: "The text moved or changed", detail: "select it again to ask for the fix" });
      session.talks.ask({ asked: "Fix what the assistant found", instruction: `An assistant said this about it: """${answer.slice(0, 2000)}""". Change it so that this is fixed, and keep everything else.`, countedAs: "Fix" }, { mode: "replace", ...found });
    },
  });
  openAssistant(asked.trim() ? { prompt: asked.trim() } : { draft: "" });
}
