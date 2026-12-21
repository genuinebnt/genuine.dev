import { attachSelection } from "../../lib/agent/attached";
import { openAssistant } from "../../lib/agent/dock";
import { locateQuote } from "../../lib/editor/rewriteTargets";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { requestEdit } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";

/** The words the quote of "Ask about this" is labelled with: "¶ 4 · 2 sentences". */
function quoteLabel(paragraph: number, quote: string): string {
  const sentences = Math.max(1, (quote.match(/[.!?]+(\s|$)/g) ?? []).length);
  return `¶ ${paragraph} · ${sentences} sentence${sentences === 1 ? "" : "s"}`;
}

/**
 * "Ask about this" (S3), the same from the desktop bar and the phone sheet: the selection is attached to the assistant
 * panel as a quote that goes with each question, and an edit the answer suggests comes back as a block diff.
 */
export function askAboutSelection(session: EditorSession, kind: SelectionKind, range: { from: number; to: number }, asked: string): void {
  const { editor } = session;
  if (!editor) return;
  const quote = editor.state.doc.textBetween(range.from, range.to, "\n");
  attachSelection({
    quote,
    label: quoteLabel(editor.state.doc.resolve(range.from).index(0) + 1, quote),
    document: session.fields.title,
    suggestFix: (answer) => {
      const found = locateQuote(editor.state.doc, quote, range);
      if (!found) return session.notify({ icon: "!", tone: "var(--warn)", text: "The text moved or changed", detail: "select it again to ask for the fix" });
      const format = kind === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in it. Answer with the new text only.";
      void requestEdit(session, { kind: "Fix", instruction: `An assistant said this about the text: """${answer.slice(0, 2000)}""". Change the text so that is fixed, keeping everything else. ${format}` }, found.from, found.to).catch(session.aiFailed);
    },
  });
  openAssistant(asked.trim() ? { prompt: asked.trim() } : { draft: "" });
}
