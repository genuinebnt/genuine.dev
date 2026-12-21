"use client";

import { useEffect, useRef } from "react";
import { useEditorState } from "@tiptap/react";
import { dropStaged, listStaged } from "../../lib/agent/staged";
import { locateQuote } from "../../lib/editor/rewriteTargets";
import { inlineAnswer } from "./aiTasks";
import { aiSuggestion, createRewrite } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";

/**
 * Edits the assistant staged for this post (it never saves a change to a live post): each appears as a rewrite card when the
 * editor opens, goes live only when the owner applies it and presses Save, and is dropped from the server once its card is
 * applied or dismissed. An edit whose words are no longer in the draft is said so and stays staged for the next time.
 */
export function useStagedEdits(session: EditorSession): void {
  const { editor, initial, notify } = session;
  // The staged id of each card on screen, by the card's own id.
  const shown = useRef(new Map<string, string>());
  const rewrites = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state).rewrites : []) });

  useEffect(() => {
    if (!editor || !initial.slug) return;
    let cancelled = false;
    void listStaged(initial.slug)
      .then((edits) => {
        if (cancelled) return;
        let missing = 0;
        for (const edit of edits) {
          const place = locateQuote(editor.state.doc, edit.quote, { from: 0, to: 0 });
          const content = place ? inlineAnswer(session, edit.replacement) : null;
          if (!place || typeof content === "string" || content === null) {
            missing += 1;
            continue;
          }
          const rewrite = createRewrite(editor.state.doc, { ...place, content, kind: "Assistant" });
          shown.current.set(rewrite.id, edit.id);
          editor.commands.putRewrite(rewrite);
        }
        if (missing > 0) {
          notify({ icon: "✦", tone: "var(--warn)", text: `${missing} suggested edit${missing > 1 ? "s" : ""} from the assistant no longer fit`, detail: "the words changed since it read the post" });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // The edits are read once when the post opens; `session` only supplies the renderer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, initial.slug]);

  // A card that left the draft (applied, dismissed or replaced) takes its staged edit with it.
  useEffect(() => {
    const live = new Set(rewrites.map((rewrite) => rewrite.id));
    for (const [card, staged] of shown.current) {
      if (live.has(card)) continue;
      shown.current.delete(card);
      void dropStaged(initial.slug, staged);
    }
  }, [rewrites, initial.slug]);
}
