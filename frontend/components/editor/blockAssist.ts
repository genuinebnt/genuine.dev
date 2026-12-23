import type { Node as ProseNode } from "@tiptap/pm/model";
import { CAPTION_INSTRUCTION, isIdentity, sortOrder, type SortDirection } from "../../lib/editor/blockActions";
import { blockRangeAt, insertTargetAt } from "../../lib/editor/composeTargets";
import { runnableIndex } from "../../lib/editor/selectionActions";
import { lastFailure } from "../../lib/runnerReport";
import { planDirectiveFix, repairInstruction } from "../../lib/editor/directiveFix";
import { plural } from "../../lib/plural";
import { imageContext } from "./aiTasks";
import { blockSource } from "./ConvertField";
import type { EditorSession } from "./useEditorSession";

/** What the tooltip's non-text actions do to an image, a table or a directive block (S5 to S7). */

/** A caption goes in after the image, as an italic line the composer's card shows before anything is written. */
export function captionImage(session: EditorSession, pos: number): void {
  const { editor } = session;
  const image = editor?.state.doc.nodeAt(pos);
  if (!editor || !image) return;
  void session.composer.run(`${CAPTION_INSTRUCTION}\n\n${imageContext(editor.state.doc, pos)}`, insertTargetAt(editor.state.doc, pos + image.nodeSize));
}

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
  editor.view.dispatch(editor.state.tr.replaceWith(pos + 1, pos + table.nodeSize - 1, rows));
  return true;
}

/** Switches a callout's tone. A menu pick by the author, not a model's answer, so it is applied straight away (⌘Z undoes it). */
export function setVariant(session: EditorSession, pos: number, variant: string): void {
  session.editor
    ?.chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos);
      if (!node) return false;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, variant });
      return true;
    })
    .run();
}

/**
 * Fixes the problems the linter reports in the directive block at `pos`: rules first, one undo step; what rules cannot
 * settle goes to the assistant, whose card shows the repair and checks it with the same linter before Accept.
 */
export function fixDirectiveArguments(session: EditorSession, pos: number): void {
  const { editor, renderer, notify } = session;
  const node = editor?.state.doc.nodeAt(pos);
  if (!editor || !node) return;
  const plan = planDirectiveFix(blockSource(session, node), renderer);
  const range = { from: pos, to: pos + node.nodeSize };
  if (plan.kind === "clean") {
    notify({ icon: "✓", tone: "var(--dim)", text: "Nothing wrong with its arguments", detail: "the linter reports no problem in this block" });
    return;
  }
  if (plan.mended > 0) {
    editor.chain().focus().insertContentAt(range, renderer.parse(plan.markdown).content ?? []).run();
    notify({ icon: "✓", tone: "var(--grn)", text: `Fixed ${plural(plan.mended, "problem")} by rule`, detail: plan.kind === "assist" ? "the rest is with the assistant" : "⌘Z undoes it" });
  }
  if (plan.kind === "assist") {
    const after = editor.state.doc.nodeAt(pos);
    void session.composer.run(repairInstruction(plan.problems), { mode: "replace", from: pos, to: pos + (after?.nodeSize ?? node.nodeSize) });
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
