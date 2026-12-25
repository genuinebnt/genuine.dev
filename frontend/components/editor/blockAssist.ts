import { Fragment, type Node as ProseNode } from "@tiptap/pm/model";
import { runAction } from "../../lib/actions/registry";
import { isIdentity, sortOrder, type SortDirection } from "../../lib/editor/blockActions";
import { blockRangeAt } from "../../lib/editor/composeTargets";
import { runnableIndex } from "../../lib/editor/selectionActions";
import { lastFailure } from "../../lib/runnerReport";
import { planDirectiveFix, repairInstruction } from "../../lib/editor/directiveFix";
import { plural } from "../../lib/plural";
import { blockSource } from "./ConvertField";
import type { EditorSession } from "./useEditorSession";

/** What the tooltip's non-text actions do to an image, a table or a directive block (S5 to S7). */

/** The header row's words, which name the columns in the Sort menu; the first row stands in for a table with no header. */
export function tableColumns(table: ProseNode): string[] {
  const header = table.firstChild;
  return header ? Array.from({ length: header.childCount }, (_, index) => header.child(index).textContent.trim() || `Column ${index + 1}`) : [];
}

/**
 * Sorts a table's body rows by `column`. The header row stays first, the cells are not touched and the whole sort is one
 * undo step; says whether it changed anything.
 */
export function sortTable(session: EditorSession, pos: number, column: number, direction: SortDirection): boolean {
  const { editor } = session;
  const table = editor?.state.doc.nodeAt(pos);
  if (!editor || table?.type.name !== "table" || table.childCount < 3) return false;
  const hasHeader = table.firstChild?.firstChild?.type.name === "tableHeader";
  const first = hasHeader ? 1 : 0;
  const body = Array.from({ length: table.childCount - first }, (_, index) => table.child(first + index));
  const order = sortOrder(body.map((row) => Array.from({ length: row.childCount }, (_, cell) => row.child(cell).textContent)), column, direction);
  if (isIdentity(order)) return false;
  const rows = [...(hasHeader && table.firstChild ? [table.firstChild] : []), ...order.map((index) => body[index])];
  return runAction("editor.putIn", { from: pos, to: pos + table.nodeSize, content: [table.copy(Fragment.from(rows)).toJSON()], stay: true }).ok;
}

/** Switches a callout's tone. A menu pick by the author, not a model's answer, so it is applied straight away (⌘Z undoes it). */
export function setVariant(session: EditorSession, pos: number, variant: string): void {
  runAction("editor.setBlock", { pos, attributes: { variant } });
}

/**
 * Fixes the problems the linter reports in the directive block at `pos`: rules first, one undo step; what rules cannot
 * settle is asked in the block's own box, where the repair is a version checked with the same linter.
 */
export function fixDirectiveArguments(session: EditorSession, pos: number): void {
  const { editor, renderer, notify } = session;
  const node = editor?.state.doc.nodeAt(pos);
  if (!editor || !node) return;
  const plan = planDirectiveFix(blockSource(session, node), renderer);
  const range = { from: pos, to: pos + node.nodeSize };
  if (plan.kind === "clean") {
    notify({ icon: "check", tone: "var(--dim)", text: "Nothing wrong with its arguments", detail: "the linter reports no problem in this block" });
    return;
  }
  if (plan.mended > 0) {
    runAction("editor.putIn", { ...range, markdown: plan.markdown });
    notify({ icon: "check", tone: "var(--grn)", text: `Fixed ${plural(plan.mended, "problem")} by rule`, detail: plan.kind === "assist" ? "the rest is with the assistant" : "⌘Z undoes it" });
  }
  if (plan.kind === "assist") {
    const after = editor.state.doc.nodeAt(pos);
    session.talks.ask({ asked: "Fix its arguments", instruction: repairInstruction(plan.problems), countedAs: "Write a block" }, { mode: "replace", from: pos, to: pos + (after?.nodeSize ?? node.nodeSize) });
  }
}

/** The error the sandbox last reported for the runnable code block holding `pos`, or `null` (not runnable, never failed, too old). */
export function runnerErrorAt(session: EditorSession, pos: number): string | null {
  const { editor } = session;
  if (!editor) return null;
  const block = blockRangeAt(editor.state.doc, pos);
  const node = block && editor.state.doc.nodeAt(block.from);
  const index = block ? runnableIndex(editor.state.doc, block.from) : null;
  return node && index !== null ? (lastFailure(session.initial.slug, index, node.textContent)?.error ?? null) : null;
}
