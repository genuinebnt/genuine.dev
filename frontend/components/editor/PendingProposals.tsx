"use client";

import { useEffect, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { aiSuggestion, type Rewrite } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";

const sameRewrites = (a: Rewrite[], b: Rewrite[] | null) =>
  b !== null && a.length === b.length && a.every((rewrite, index) => rewrite === b[index]);

/**
 * The AI tab's list of rewrites waiting in the draft, as the one proposal card (Refresh30 M317,
 * Refresh28 M278): the old text struck, the new text bold, Apply / Edit / Next. Two or more are
 * walked one at a time, so the tab never shows a wall of diffs.
 */
export function PendingProposals({ session }: { session: EditorSession }) {
  const { editor } = session;
  const rewrites = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrites : []), equalityFn: sameRewrites });
  const [at, setAt] = useState(0);
  const total = rewrites.length;
  const index = Math.min(at, Math.max(total - 1, 0));

  // Applying or dismissing the last card of a deck must land on a card that still exists.
  useEffect(() => {
    if (at !== index) setAt(index);
  }, [at, index]);

  const current = rewrites[index];
  if (!editor || !current) return null;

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
        <button type="button" className="p" onClick={() => editor.chain().acceptRewrite(current.id).run()}>
          Apply
        </button>
        <button type="button" onClick={edit}>
          Edit
        </button>
        {total > 1 ? (
          <button type="button" className="ghost" onClick={() => setAt((index + 1) % total)}>
            Next →
          </button>
        ) : (
          <button type="button" className="ghost" onClick={() => editor.chain().focus(undefined, { scrollIntoView: false }).rejectRewrite(current.id).run()}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
