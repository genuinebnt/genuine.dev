import { attachSelection } from "../../lib/agent/attached";
import { openAssistant } from "../../lib/agent/dock";
import { selectionLabel } from "../../lib/agent/editorContext";
import { locateQuote, quoteOf } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { requestEdit } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";

/**
 * "Ask about this" (S3), the same from the desktop bar and the phone sheet: the selection is attached to the assistant
 * panel as a quote that goes with each question, and an edit the answer suggests comes back as a block diff.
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
      const format = kind === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in it. Answer with the new text only.";
      void requestEdit(session, { kind: "Fix", instruction: `An assistant said this about the text: """${answer.slice(0, 2000)}""". Change the text so that is fixed, keeping everything else. ${format}` }, found.from, found.to).catch(session.aiFailed);
    },
  });
  openAssistant(asked.trim() ? { prompt: asked.trim() } : { draft: "" });
}

/**
 * A question typed where changes are asked for too: it is answered in the panel, because an answer proposed as an edit would
 * take the place of the author's own text.
 */
export function answerAboutSelection(session: EditorSession, kind: SelectionKind, range: { from: number; to: number }, asked: string, panelOn: boolean): void {
  if (panelOn) return askAboutSelection(session, kind, range, asked);
  session.notify({ icon: "star", tone: "var(--warn)", text: "The assistant answers questions, and it is off", detail: "switch it on in Settings, or say what to change" });
}
