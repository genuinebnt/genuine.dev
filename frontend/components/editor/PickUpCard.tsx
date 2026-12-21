"use client";

import { useEffect, useRef, useState } from "react";
import { headingAt, pickUp, type PickUp } from "../../lib/editor/pickUp";
import { doneMeter } from "../../lib/editor/startPost/recipes";
import type { EditorSession } from "./useEditorSession";

/**
 * Pick up where I left off (board A4, N9): shown on a draft that was last edited a day or more ago. It only gathers what the
 * draft already says (the section the cursor was in, notes to self, what the kind of post still needs), so it runs with the
 * assistant off.
 */
export function PickUpCard({ session }: { session: EditorSession }) {
  const { editor, initial, tab } = session;
  const caretKey = `pickup-caret:${tab}`;
  const dismissKey = `pickup-seen:${tab}:${initial.updated_at ?? ""}`;
  const [hidden, setHidden] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [caret, setCaret] = useState<string | null>(null);

  // Read once the draft is open: storage is not there on the server.
  useEffect(() => {
    try {
      setCaret(localStorage.getItem(caretKey));
      setHidden(sessionStorage.getItem(dismissKey) !== null);
    } catch {
      setHidden(false);
    }
    setLoaded(true);
  }, [caretKey, dismissKey]);

  // Remember the section the cursor is in, for the next visit.
  useEffect(() => {
    if (!editor) return;
    const remember = () => {
      const heading = headingAt(editor.state.doc, editor.state.selection.from);
      try {
        if (heading) localStorage.setItem(caretKey, heading);
      } catch {
        // Storage blocked: nothing to come back to.
      }
    };
    editor.on("selectionUpdate", remember);
    return () => {
      editor.off("selectionUpdate", remember);
    };
  }, [editor, caretKey]);

  // The brief is made once, when the draft has opened and the last cursor spot is read; typing does not rewrite it under the writer.
  const [brief, setBrief] = useState<PickUp | null>(null);
  const made = useRef(false);
  const recipes = session.startPost.recipes;
  useEffect(() => {
    if (made.current || !editor || !loaded || !initial.updated_at) return;
    made.current = true;
    const markdown = session.markdown();
    const recipe = recipes.find((candidate) => candidate.id === session.fields.postKind);
    const missing = recipe ? doneMeter(recipe, markdown, null).filter((result) => result.state === "missing" || result.state === "partial").map((result) => result.need.label) : [];
    setBrief(pickUp({ updatedAt: initial.updated_at, now: Date.now(), markdown, caretHeading: caret, missing }));
  }, [editor, loaded, initial.updated_at, caret, recipes, session]);

  if (hidden || !brief || !editor) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(dismissKey, "1");
    } catch {
      // Storage blocked: it returns on reload.
    }
  };
  const goTo = () => {
    let at: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (at === null && node.type.name === "heading" && node.textContent === brief.where) at = pos;
      return at === null;
    });
    if (at !== null) editor.chain().focus().setTextSelection(at + 1).scrollIntoView().run();
    dismiss();
  };
  return (
    <div className="ab-card a ab-pickup" role="group" aria-label="Pick up where you left off" data-tile="pick-up">
      <div className="ab-row">
        <span className="ab-k a">Welcome back · last edited {brief.ago}</span>
        <span className="ab-m r">no AI, no cost</span>
      </div>
      <div style={{ display: "grid", gap: 8, fontSize: 13, color: "var(--mut)" }}>
        {brief.where && (
          <div className="ab-row">
            <span className="ab-chip">You were in</span>
            <span style={{ color: "var(--fg)" }}>{brief.where}</span>
          </div>
        )}
        {brief.noteCount > 0 && (
          <div className="ab-row">
            <span className="ab-chip w">{brief.noteCount === 1 ? "1 note to self" : `${brief.noteCount} notes to self`}</span>
            <span>{brief.notes.map((note) => `"${note}"`).join(", ")}</span>
          </div>
        )}
        {brief.missing.length > 0 && (
          <div className="ab-row">
            <span className="ab-chip">{brief.missing.length === 1 ? "1 thing the recipe still needs" : `${brief.missing.length} things the recipe still needs`}</span>
            <span>{brief.missing.map((label) => `"${label}"`).join(", ")}</span>
          </div>
        )}
      </div>
      <div className="ab-btns">
        {brief.where && (
          <button type="button" className="ab-btn pri sm" onClick={goTo}>
            Go to {brief.where}
          </button>
        )}
        <button type="button" className="ab-btn ghost sm" onClick={dismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
