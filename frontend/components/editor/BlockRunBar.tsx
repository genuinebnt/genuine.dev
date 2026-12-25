"use client";

import { useEditorState } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import { blockRunOf, blocksLabel, countOf, type BlockRun } from "../../lib/editor/blockRange";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import { openAt } from "./extensions/itemTalks";
import { focusField, isMouse } from "./talk/focusField";
import type { EditorSession } from "./useEditorSession";
import LineIcon from "@/components/ui/LineIcon";

/** Opens the small chat about every block of the run together, or `null` when there is nothing to ask or no one to ask. */
function askAboutRun({ editor, aiModel, talks }: EditorSession, run: BlockRun | null): (() => void) | null {
  if (!editor || !run || !aiModel || quoteOf(editor.state.doc, run.from, run.to).trim() === "") return null;
  return () => {
    talks.open({ mode: "replace", from: run.from, to: run.to });
    if (isMouse()) focusField(editor);
  };
}

/**
 * What can be done with several blocks selected together: the Library's bar for picked rows, held at the foot of the page
 * so it is in reach however long the selection is.
 */
export function BlockRunBar({ session }: { session: EditorSession }) {
  const { editor } = session;
  const state = useEditorState({ editor, selector: ({ editor: e }) => {
    const run = blockRunOf(e.state.selection);
    return { run, count: e.state.doc.childCount, asking: openAt(e.state, run?.from) !== null };
  } });
  const { run, count, asking } = state;
  // While the blocks are asked about, their box has everything to do with them.
  if (!run || asking) return null;
  const ask = askAboutRun(session, run);
  const clear = () => editor.commands.command(({ tr }) => (tr.setSelection(Selection.near(tr.selection.$from)), true));

  return (
    <div className="ed-run">
      {/* A press must not take the focus from the page: the keyboard still acts on the selected blocks. */}
      <div className="k-bulk" role="toolbar" aria-label="Selected blocks" onMouseDown={(event) => event.preventDefault()}>
        <b aria-live="polite">{blocksLabel(countOf(run))}</b>
        <span className="ed-run-hint">tap to add or remove</span>
        <span className="k-vr" />
        {ask && (
          <button type="button" className="k-btn xs" onClick={ask}>
            Ask ✦
          </button>
        )}
        <button type="button" className="k-btn xs" aria-label="Move up" data-tip="Move up" disabled={run.first === 0} onClick={() => void runAction("editor.moveBlock", { direction: "up" })}>
          <LineIcon name="up" size={12} />
        </button>
        <button type="button" className="k-btn xs" aria-label="Move down" data-tip="Move down" disabled={run.last === count - 1} onClick={() => void runAction("editor.moveBlock", { direction: "down" })}>
          <LineIcon name="down" size={12} />
        </button>
        <button type="button" className="k-btn xs" onClick={() => void runAction("editor.duplicateBlock")}>
          Duplicate
        </button>
        <span className="end">
          <button type="button" className="k-btn xs bad" onClick={() => void runAction("editor.deleteBlock")}>
            Delete
          </button>
          <button type="button" className="k-btn ghost xs ed-run-clear" onClick={clear}>
            Clear
          </button>
        </span>
      </div>
    </div>
  );
}
