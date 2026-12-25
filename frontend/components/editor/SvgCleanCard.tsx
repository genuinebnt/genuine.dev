"use client";

import { useMemo, useState } from "react";
import { runAction } from "../../lib/actions/registry";
import { cleanRows, DESCRIBE_DRAWING, drawingFacts, extractSvg, readDescription, withCleanedSvg, type DrawingWords } from "../../lib/editor/svgClean";
import type { SvgCleaned } from "../../lib/editor/renderWasm";
import { useHeldRange } from "./useHeldRange";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import { failureWords } from "../../lib/failureWords";

type Outcome = { name: "ready"; cleaned: SvgCleaned } | { name: "failed"; why: string };

/**
 * Clean this SVG (Agent board, "Clean a pasted SVG, then audit it"): the block's drawing is sanitized, put on theme tokens and given
 * ids a post can animate, here in the browser with no model. The title the report proposes is written only when accepted. A model,
 * when one is set up, can be asked for better words and a description; it is sent the drawn words and the post's brief, never its text.
 */
export function SvgCleanCard({ session, block, markdown, onClose }: { session: EditorSession; block: { from: number; to: number }; markdown: string; onClose: () => void }) {
  const { editor, renderer } = session;
  const [accepted, setAccepted] = useState<Partial<DrawingWords>>({});
  const [written, setWritten] = useState<DrawingWords | null>(null);
  const [asking, setAsking] = useState(false);
  const place = useHeldRange(editor, block.from, block.to);
  const found = useMemo(() => extractSvg(markdown), [markdown]);
  const outcome = useMemo<Outcome>(() => {
    if (!found) return { name: "failed", why: "There is no SVG in this block." };
    try {
      return { name: "ready", cleaned: renderer.cleanSvg(found.svg, accepted) };
    } catch (error) {
      return { name: "failed", why: failureWords(error, "That SVG could not be read.") };
    }
  }, [found, renderer, accepted]);

  const describe = async () => {
    if (outcome.name !== "ready") return;
    setAsking(true);
    try {
      const words = readDescription(await session.ask(DESCRIBE_DRAWING, drawingFacts(outcome.cleaned.svg, outcome.cleaned.targets), { before: "", after: "" }));
      if (words) setWritten(words);
      else session.notify({ icon: "alert", tone: "var(--warn)", text: "No description came back", detail: "nothing was changed" });
    } catch (error) {
      session.aiFailed(error);
    } finally {
      setAsking(false);
    }
  };

  const apply = () => {
    if (!editor || !found || outcome.name !== "ready") return;
    const { from, to, changed } = place();
    if (changed) {
      session.notify({ icon: "alert", tone: "var(--warn)", text: "The block changed since", detail: "run Clean this SVG again" });
      onClose();
      return;
    }
    runAction("editor.putIn", { from, to, markdown: withCleanedSvg(markdown, found, outcome.cleaned.svg) });
    onClose();
  };

  const rows = outcome.name === "ready" ? cleanRows(outcome.cleaned) : [];
  const targets = outcome.name === "ready" ? outcome.cleaned.targets : [];
  const proposed = outcome.name === "ready" && !outcome.cleaned.title ? outcome.cleaned.proposed_title : null;
  return (
    <div className="ag-cardx" role="group" aria-label="Clean this SVG">
      <ResultHead title="✦ Clean this SVG" line={outcome.name === "ready" ? "ready to replace it" : outcome.why} finished={outcome.name === "failed"}>
        <span className="tp">{written ? "words by the model" : "no model used"}</span>
      </ResultHead>
      {outcome.name === "failed" && <div className="issue">{outcome.why} Nothing was changed.</div>}
      {outcome.name === "ready" && (
        <>
          <div className="ag-tbl">
            {rows.map((row) => (
              <div key={row.id} className="ag-ln">
                <span className={`ag-sv${row.tone === "warn" ? " w" : ""}`} aria-hidden="true" />
                <span>
                  <b>{row.title}</b>
                  <small>{row.id === "title" && written ? `proposed: “${written.title}” · ${written.desc}` : row.detail}</small>
                </span>
                {row.id === "title" ? (
                  <span className="ag-pair">
                    {(written || proposed) && (
                      <button type="button" onClick={() => setAccepted(written ?? { title: proposed ?? undefined })}>
                        Accept
                      </button>
                    )}
                    {session.aiModel && !written && (
                      <button type="button" disabled={asking} onClick={() => void describe()}>
                        {asking ? "Writing…" : "✦ Describe"}
                      </button>
                    )}
                  </span>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
          {asking && <Working label="Describing the drawing" />}
          {targets.length > 0 && (
            <p className="cap">
              Animatable targets: {targets.slice(0, 12).map((target) => target.id).join(" · ")}
              {targets.length > 12 ? " …" : ""}
            </p>
          )}
          <div className="k-ai-acts">
            <button className="go" type="button" onClick={apply}>
              Replace the SVG
            </button>
            <button type="button" onClick={onClose}>
              Discard
            </button>
          </div>
        </>
      )}
    </div>
  );
}
