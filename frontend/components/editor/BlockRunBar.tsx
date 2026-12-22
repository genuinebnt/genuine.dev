"use client";

import { useEditorState } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { runAction } from "../../lib/actions/registry";
import { blockRunOf, type BlockRun } from "../../lib/editor/blockRange";
import { quoteOf } from "../../lib/editor/rewriteTargets";
import { useAssistantOn } from "../../lib/agent/available";
import { askAboutSelection } from "./askAbout";
import type { EditorSession } from "./useEditorSession";

export const countOf = (run: BlockRun): number => run.last - run.first + 1;
export const blocksLabel = (count: number): string => `${count} block${count === 1 ? "" : "s"}`;

/** Asks the assistant about every block of the run, or `null` when there is nothing to ask or no one to ask. */
export function useAskAboutRun(session: EditorSession, run: BlockRun | null): (() => void) | null {
  const assistantOn = useAssistantOn();
  const { editor, aiModel } = session;
  if (!editor || !run || !assistantOn || !aiModel) return null;
  const range = { from: run.from, to: run.to };
  if (quoteOf(editor.state.doc, range.from, range.to).trim() === "") return null;
  return () => askAboutSelection(session, "text", range, "");
}

/**
 * What can be done with several blocks selected together: the Library's bar for picked rows, held at the foot of the page
 * so it is in reach however long the selection is.
 */
export function BlockRunBar({ session }: { session: EditorSession }) {
  const { editor } = session;
  const state = useEditorState({ editor, selector: ({ editor: e }) => (e ? { run: blockRunOf(e.state.selection), count: e.state.doc.childCount } : null) });
  const run = state?.run ?? null;
  const ask = useAskAboutRun(session, run);
  if (!editor || !state || !run) return null;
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
          ↑
        </button>
        <button type="button" className="k-btn xs" aria-label="Move down" data-tip="Move down" disabled={run.last === state.count - 1} onClick={() => void runAction("editor.moveBlock", { direction: "down" })}>
          ↓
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
