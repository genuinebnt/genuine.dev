import { blockTargetAt, insertTargetAt } from "../../lib/editor/composeTargets";
import { transitionInstruction, transitionPlan } from "../../lib/editor/sections";
import type { Tool } from "../../lib/editor/tools";
import { requestRewrite } from "./aiTasks";
import { runClarityPass, runConsistency, runStylePass } from "./passTools";
import type { EditorSession } from "./useEditorSession";
import type { ComposeTarget } from "./useComposer";

/** Where `tool`'s answer goes for the editor's current selection, by the scope the tool declares. */
function targetFor(session: EditorSession, tool: Tool): ComposeTarget | null {
  const { editor } = session;
  if (!editor) return null;
  const { doc, selection } = editor.state;
  switch (tool.scope) {
    case "start":
      return { mode: "insert", from: 0, to: 0 };
    case "selection":
      return { mode: "replace", from: selection.from, to: selection.to };
    case "block":
      return blockTargetAt(doc, selection.from);
    case "after":
      return insertTargetAt(doc, selection.to);
  }
}

/**
 * Runs a registry tool through the block composer, the same card `/ai` and the tooltip use. An answer that
 * goes beside the selection cannot see it, so the instruction carries the selected words.
 */
export function runTool(session: EditorSession, tool: Tool): void {
  const { editor, composer } = session;
  if (tool.handler && editor && runHandled(session, tool)) return;
  if (tool.strip && editor) {
    const { from, to } = editor.state.selection;
    void requestRewrite(session, tool.label, from, to).catch(session.aiFailed);
    return;
  }
  const target = targetFor(session, tool);
  if (!editor || !target) return;
  const { from, to, empty } = editor.state.selection;
  const selected = empty ? "" : editor.state.doc.textBetween(from, to, "\n");
  const aboutSelection = selected && target.mode === "insert" ? `The selected text is: “${selected}”. ` : "";
  void composer.run(`${aboutSelection}${tool.instruction}`, target, { keepsWords: tool.keepsWords });
}

/** The tools that do more than send an instruction: rules in the browser first, or a card. True once handled. */
function runHandled(session: EditorSession, tool: Tool): boolean {
  const { editor, composer } = session;
  if (!editor) return false;
  const { from, to, empty } = editor.state.selection;
  switch (tool.handler) {
    case "clarity":
      void runClarityPass(session).catch(session.aiFailed);
      return true;
    case "style-pass":
      void runStylePass(session).catch(session.aiFailed);
      return true;
    case "consistency":
      void runConsistency(session).catch(session.aiFailed);
      return true;
    case "define": {
      const term = empty ? "" : editor.state.doc.textBetween(from, to, " ").trim();
      if (!term || term.split(/\s+/).length > 5) {
        session.notify({ icon: "?", tone: "var(--warn)", text: "Select just the term", detail: "one to five words" });
        return true;
      }
      session.showToolCard({ kind: "define", term, after: insertTargetAt(editor.state.doc, to).from });
      return true;
    }
    case "transition": {
      const plan = transitionPlan(editor.state.doc, from, to);
      if (!plan) {
        session.notify({ icon: "¶", tone: "var(--warn)", text: "Put the caret in a heading, or select across two sections", detail: "the bridge goes between them" });
        return true;
      }
      void composer.run(transitionInstruction(plan), { mode: "insert", from: plan.insertAt, to: plan.insertAt });
      return true;
    }
    default:
      return false;
  }
}
