"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { measure } from "../../lib/editor/metadata";
import { parseTldr, TLDR_INSTRUCTION, tldrCallout, type Tldr } from "../../lib/editor/titleLab";
import { tldrPromiseNote } from "../../lib/editor/startPost/promise";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

type Phase = { name: "loading" } | { name: "ready"; tldr: Tldr } | { name: "failed" };

/** How much of a long draft the summary is written from; the start carries the argument. */
const TLDR_SOURCE_CHARS = 6000;

/**
 * TL;DR (board "Editor · title and hook lab", TL;DR card): the post in one line and in three, written only from the
 * post. The line becomes the summary; the three lines become a callout at the top, as one undoable edit.
 */
export function TldrCard({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { editor, renderer, fields } = session;
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [round, setRound] = useState(0);
  const reported = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPhase({ name: "loading" });
    session
      .ask(`${TLDR_INSTRUCTION}${tldrPromiseNote(fields.promise)}`, `${fields.title}\n\n${session.markdown().slice(0, TLDR_SOURCE_CHARS)}`)
      .then((answer) => {
        const tldr = parseTldr(answer);
        if (!tldr) throw new Error("The AI did not return a summary");
        if (!cancelled) setPhase({ name: "ready", tldr });
      })
      .catch((error) => {
        if (cancelled) return;
        if (!reported.current) {
          reported.current = true;
          session.aiFailed(error);
        }
        setPhase({ name: "failed" });
      });
    return () => {
      cancelled = true;
    };
    // Starts when the card opens and again on "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const insertCallout = (tldr: Tldr) => {
    if (!editor) return;
    editor.chain().focus().insertContentAt(0, renderer.parse(tldrCallout(tldr)).content ?? []).run();
    onClose();
  };
  const setSummary = (tldr: Tldr) => {
    session.takeFields({ summary: tldr.oneLine }, { text: "Summary written", detail: measure(tldr.oneLine).label });
  };

  return (
    <div className="ag-cardx" role="group" aria-label="TL;DR">
      <ResultHead title="✦ TL;DR" line={phase.name === "loading" ? "reading" : phase.name === "ready" ? "ready to insert" : "no answer"} finished={phase.name === "failed"}>
        {phase.name === "ready" && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            from the post only
          </span>
        )}
      </ResultHead>
      {phase.name === "loading" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <Working label="Reading the draft for its main points" />
        </>
      )}
      {phase.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {phase.name === "ready" && (
        <>
          <div className="cap">One line · {measure(phase.tldr.oneLine).label}</div>
          <div className="ea-q">{phase.tldr.oneLine}</div>
          {phase.tldr.bullets.length > 0 && (
            <>
              <div className="cap">Three lines</div>
              <div className="ea-list">
                <ul>
                  {phase.tldr.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
          <div className="k-ai-acts">
            <button className="go" type="button" disabled={!measure(phase.tldr.oneLine).fits} onClick={() => setSummary(phase.tldr)}>
              Use as the summary
            </button>
            {phase.tldr.bullets.length > 0 && (
              <button type="button" onClick={() => insertCallout(phase.tldr)}>
                Add the callout at the top
              </button>
            )}
          </div>
        </>
      )}
      <div className="k-ai-acts">
        {phase.name !== "loading" && (
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
