"use client";

import { useEffect, useRef, useState } from "react";
import { runAction } from "../../lib/actions/registry";
import { plural } from "../../lib/plural";
import FillBar from "../ui/FillBar";
import { ResultHead } from "./ResultHead";
import { useHeldRange } from "./useHeldRange";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

type Phase = { name: "asking" } | { name: "failed" } | { name: "ready"; markdown: string; delta: number };

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** A whole section said in fewer words, shown before it replaces the one in the draft. */
export function TightenCard({ session, section, heading, onClose }: { session: EditorSession; section: { from: number; to: number }; heading: string; onClose: () => void }) {
  const { editor, renderer } = session;
  const [phase, setPhase] = useState<Phase>({ name: "asking" });
  const [round, setRound] = useState(0);
  const place = useHeldRange(editor, section.from, section.to);
  /** The section as it was sent, which must still be the one in the draft when its replacement is taken. */
  const sent = useRef("");
  const sectionNow = () => {
    const { from, to } = place();
    return { from, to, source: editor ? renderer.serialize(editor.schema.topNodeType.create(null, editor.state.doc.slice(from, to).content)) : "" };
  };

  useEffect(() => {
    if (!editor) return;
    const stop = new AbortController();
    const { source } = sectionNow();
    sent.current = source;
    setPhase({ name: "asking" });
    session
      .ask("Tighten this section: cut repetition and filler, keep every fact, heading, code block, link and ::: directive exactly as written. Answer with the section's Markdown only.", source, undefined, stop.signal)
      .then((markdown) => !stop.signal.aborted && setPhase({ name: "ready", markdown, delta: words(markdown) - words(source) }))
      .catch((error) => {
        if (stop.signal.aborted) return;
        session.aiFailed(error);
        setPhase({ name: "failed" });
      });
    return () => stop.abort();
    // Asks when the card opens and on Try again, never because the draft changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const replace = () => {
    if (!editor || phase.name !== "ready") return;
    const { from, to, source } = sectionNow();
    if (source !== sent.current) {
      session.notify({ icon: "alert", tone: "var(--warn)", text: "The section changed since", detail: "press Try again to tighten the new text" });
      return;
    }
    runAction("editor.putIn", { from, to, markdown: phase.markdown });
    onClose();
  };

  const change = phase.name === "ready" ? `${plural(Math.abs(phase.delta), "word")} ${phase.delta <= 0 ? "shorter" : "longer"}` : "";
  return (
    <div className="ag-cardx" role="group" aria-label="Tighten this section">
      <ResultHead title={`✦ Tighten${change ? ` · ${change}` : ""}`} line={phase.name === "asking" ? "writing" : phase.name === "failed" ? "no answer" : change} finished={phase.name === "failed"} />
      {heading && <p className="sub">{heading}</p>}
      {phase.name === "asking" && (
        <>
          <FillBar fraction={null} />
          <Working label="Rewriting the section with fewer words" />
        </>
      )}
      {phase.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {phase.name === "ready" && <div className="pv ed-tight">{phase.markdown}</div>}
      <div className="k-ai-acts">
        {phase.name === "ready" && (
          <button className="go" type="button" onClick={replace}>
            Replace section
          </button>
        )}
        {phase.name !== "asking" && (
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        )}
        <button type="button" onClick={onClose}>
          {phase.name === "asking" ? "Stop" : "Discard"}
        </button>
      </div>
    </div>
  );
}
