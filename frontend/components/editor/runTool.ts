import { PROSE_ABOUT_CODE, unquotedClaims } from "../../lib/editor/codeActions";
import { blockRangeAt, blockTargetAt, insertTargetAt } from "../../lib/editor/composeTargets";
import type { Tool } from "../../lib/editor/tools";
import { requestRewrite } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";
import type { ComposeTarget, Verify } from "./useComposer";

/** Where `tool`'s answer goes for the editor's current selection, by the scope the tool declares. */
function targetFor(session: EditorSession, tool: Tool, range: Range): ComposeTarget | null {
  const { editor } = session;
  if (!editor) return null;
  const { doc } = editor.state;
  const selection = range;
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
export function runTool(session: EditorSession, tool: Tool, over?: Range): void {
  const { editor, composer } = session;
  if (!editor) return;
  const { from, to } = over ?? editor.state.selection;
  if (tool.strip) {
    void requestRewrite(session, tool.label, from, to).catch(session.aiFailed);
    return;
  }
  const target = targetFor(session, tool, { from, to });
  if (!target) return;
  const selected = to > from ? editor.state.doc.textBetween(from, to, "\n") : "";
  const aboutSelection = selected && target.mode === "insert" ? `The selected text is: “${selected}”. ` : "";
  void composer.run(`${aboutSelection}${tool.instruction}`, target, { keepsWords: tool.keepsWords, verify: verifierFor(session, tool, from) });
}

type Range = { from: number; to: number };

/**
 * Prose about code claims things about the code; every quote in it must be in the code block it is about (W13). Other
 * tools have no such promise to keep.
 */
function verifierFor(session: EditorSession, tool: Tool, pos: number): Verify | undefined {
  const { editor } = session;
  if (!editor || !PROSE_ABOUT_CODE.has(tool.id)) return undefined;
  const block = blockRangeAt(editor.state.doc, pos);
  const source = block ? (editor.state.doc.nodeAt(block.from)?.textContent ?? "") : "";
  return (answer) => unquotedClaims(answer, source).map((quote) => `Quoted but not in your code: \`${quote}\``);
}
