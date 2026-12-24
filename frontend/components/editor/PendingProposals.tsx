"use client";

import { runAction } from "../../lib/actions/registry";
import { useEffect, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { acceptAllRewrites, aiSuggestion, type Rewrite } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";

const sameRewrites = (a: Rewrite[], b: Rewrite[] | null) =>
  b !== null && a.length === b.length && a.every((rewrite, index) => rewrite === b[index]);

/** The rewrites the author turned down whose words are still in the draft, so they can be shown again. */
const canReturn = (rejected: Rewrite[]) => rejected.filter((rewrite) => rewrite.to > rewrite.from);

/**
 * The AI tab's tray of rewrites waiting in the draft, as the one proposal card (Refresh30 M317,
 * Refresh28 M278): the old text struck, the new text bold, Apply / Edit / Next. Two or more are
 * walked one at a time, so the tab never shows a wall of diffs, and can be settled together. One
 * turned down can be brought back.
 */
export function PendingProposals({ session }: { session: EditorSession }) {
  const { editor } = session;
  const rewrites = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrites : []), equalityFn: sameRewrites });
  const turnedDown = useEditorState({ editor, selector: ({ editor: e }) => (e ? canReturn(aiSuggestion(e.state).rejected) : []), equalityFn: sameRewrites });
  const [at, setAt] = useState(0);
  const total = rewrites.length;
  const index = Math.min(at, Math.max(total - 1, 0));

  // Applying or dismissing the last card of a deck must land on a card that still exists.
  useEffect(() => {
    if (at !== index) setAt(index);
  }, [at, index]);

  const current = rewrites[index];
  if (!editor || (!current && turnedDown.length === 0)) return null;

  const back = turnedDown.length > 0 && (
    <div className="all">
      <span>{turnedDown.length} turned down</span>
      <button type="button" onClick={() => editor.commands.restoreRewrite(turnedDown[turnedDown.length - 1].id)}>
        Bring back the last
      </button>
    </div>
  );
  if (!current) {
    return (
      <div className="ed-pp" data-tile="editor-ai-proposal" role="group" aria-label="Proposals turned down">
        {back}
      </div>
    );
  }

  const edit = () => {
    const end = editor.state.doc.content.size;
    editor.chain().focus().setTextSelection({ from: Math.min(current.from, end), to: Math.min(current.to, end) }).scrollIntoView().run();
  };

  return (
    <div className="ed-pp" data-tile="editor-ai-proposal" role="group" aria-label="Proposals waiting in the draft">
      <span className="k" aria-live="polite">
        ✦ {total} waiting{total > 1 ? ` · ${index + 1} of ${total}` : ""}
      </span>
      <span className="old">{current.original}</span>
      <span className="new">{current.text}</span>
      {current.stale && <span className="stale">you edited this block</span>}
      <div className="btns">
        <button type="button" className="p" onClick={() => void runAction("editor.acceptRewrite", { id: current.id, stay: true })}>
          Apply
        </button>
        <button type="button" onClick={edit}>
          Edit
        </button>
        <button type="button" onClick={() => editor.chain().focus(undefined, { scrollIntoView: false }).rejectRewrite(current.id).run()}>
          Dismiss
        </button>
        {total > 1 && (
          <button type="button" className="ghost" onClick={() => setAt((index + 1) % total)}>
            Next →
          </button>
        )}
      </div>
      {total > 1 && (
        <div className="all">
          <button type="button" onClick={() => acceptAllRewrites(editor)}>
            Apply all {total}
          </button>
          <button type="button" onClick={() => editor.commands.dismissSuggestion()}>
            Dismiss all
          </button>
        </div>
      )}
      {back}
    </div>
  );
}
