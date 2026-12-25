"use client";

import { useState } from "react";
import { tieFromSelection, tieState } from "../../lib/editor/referenceTies";
import type { TextQuote } from "../../lib/textQuote";
import type { Editor } from "@tiptap/react";
import ErrorNote from "../ui/ErrorNote";

const QUOTE_SHOWN = 80;

/**
 * The line under a reference that says which sentence it supports (R3): the paragraph and the words,
 * or "no longer in text" when the sentence was rewritten. A reference is tied to the words selected in the
 * draft, and untied with one press; the reference itself is never touched.
 */
export function ReferenceTie({ editor, blocks, cite, onChange }: { editor: Editor; blocks: string[]; cite: TextQuote | null; onChange: (cite: TextQuote | null) => void }) {
  const [problem, setProblem] = useState<string | null>(null);

  function tieToSelection() {
    const { from, to } = editor.state.selection;
    const tie = tieFromSelection(editor.state.doc, from, to);
    if (!tie) {
      setProblem("Select some words inside one paragraph of the draft first.");
      return;
    }
    setProblem(null);
    onChange(tie.cite);
  }

  const state = cite ? tieState(blocks, cite) : null;
  return (
    <>
      {cite && state && (
        <div className={`ed-tie${state.state === "gone" ? " gone" : ""}`}>
          <i>{state.state === "found" ? `cited in ¶ ${state.paragraph}` : "no longer in text"}</i>
          <q>{cite.quote.length > QUOTE_SHOWN ? `${cite.quote.slice(0, QUOTE_SHOWN - 1)}…` : cite.quote}</q>
        </div>
      )}
      <div className="ed-found-acts">
        {(!cite || state?.state === "gone") && (
          <button type="button" className="k-chip sm" onClick={tieToSelection}>
            {cite ? "Tie again to selection" : "Tie to selection"}
          </button>
        )}
        {cite && (
          <button type="button" className="k-chip sm" onClick={() => onChange(null)}>
            Remove tie
          </button>
        )}
      </div>
      {problem && <ErrorNote>{problem}</ErrorNote>}
    </>
  );
}
