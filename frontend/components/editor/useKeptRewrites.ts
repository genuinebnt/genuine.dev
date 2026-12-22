"use client";

import { useEffect } from "react";
import { locateQuote } from "../../lib/editor/rewriteTargets";
import { keepRewrites, readKeptRewrites } from "../../lib/editor/waitingRewrites";
import { aiSuggestion, keptRewrite, restoredRewrite } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";

/** Puts the suggestions that were waiting when this draft was last open back on their words, and keeps the ones waiting now. */
export function useKeptRewrites(session: EditorSession): void {
  const { editor, initial } = session;
  useEffect(() => {
    const { slug } = initial;
    if (!editor || !slug) return;
    const back = readKeptRewrites(slug).flatMap((kept) => {
      const place = locateQuote(editor.state.doc, kept.current, kept);
      return place ? [restoredRewrite(editor.state.doc, { ...kept, ...place })] : [];
    });
    if (back.length > 0) editor.commands.putRewrites(back);

    let last = aiSuggestion(editor.state).rewrites;
    const keep = () => {
      const { rewrites } = aiSuggestion(editor.state);
      if (rewrites === last) return;
      last = rewrites;
      // An edit the assistant staged is kept by the server and comes back from there.
      keepRewrites(slug, rewrites.filter((rewrite) => !rewrite.staged).map((rewrite) => keptRewrite(editor.state.doc, rewrite)));
    };
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(keep, 300);
    };
    editor.on("transaction", soon);
    window.addEventListener("pagehide", keep);
    return () => {
      editor.off("transaction", soon);
      window.removeEventListener("pagehide", keep);
      window.clearTimeout(timer);
      if (!editor.isDestroyed) keep();
    };
  }, [editor, initial]);
}
