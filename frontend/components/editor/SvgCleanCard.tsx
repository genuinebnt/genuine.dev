"use client";

import { useMemo, useState } from "react";
import type { Node } from "@tiptap/pm/model";
import { cleanRows, extractSvg, withCleanedSvg } from "../../lib/editor/svgClean";
import type { SvgCleaned } from "../../lib/editor/renderWasm";
import type { EditorSession } from "./useEditorSession";

type Outcome = { name: "ready"; cleaned: SvgCleaned } | { name: "failed"; why: string };

/**
 * Clean this SVG (Agent board, "Clean a pasted SVG, then audit it"): the block's drawing is sanitized, put on theme tokens and given
 * ids a post can animate, here in the browser with no model. The title the report proposes is written only when accepted.
 */
export function SvgCleanCard({ session, doc, block, markdown, onClose }: { session: EditorSession; doc: Node; block: { from: number; to: number }; markdown: string; onClose: () => void }) {
  const { editor, renderer } = session;
  const [title, setTitle] = useState<string | undefined>(undefined);
  const found = useMemo(() => extractSvg(markdown), [markdown]);
  const outcome = useMemo<Outcome>(() => {
    if (!found) return { name: "failed", why: "There is no SVG in this block." };
    try {
      return { name: "ready", cleaned: renderer.cleanSvg(found.svg, { title }) };
    } catch (error) {
      return { name: "failed", why: error instanceof Error ? error.message : "That SVG could not be read." };
    }
  }, [found, renderer, title]);

  const apply = () => {
    if (!editor || !found || outcome.name !== "ready") return;
    if (editor.state.doc !== doc) {
      session.notify({ icon: "!", tone: "var(--warn)", text: "The block changed since", detail: "run Clean this SVG again" });
      onClose();
      return;
    }
    editor.chain().focus().insertContentAt(block, renderer.parse(withCleanedSvg(markdown, found, outcome.cleaned.svg)).content ?? []).run();
    onClose();
  };

  const rows = outcome.name === "ready" ? cleanRows(outcome.cleaned) : [];
  const targets = outcome.name === "ready" ? outcome.cleaned.targets : [];
  const proposed = outcome.name === "ready" && !outcome.cleaned.title ? outcome.cleaned.proposed_title : null;
  return (
    <div className="ag-cardx" role="group" aria-label="Clean this SVG">
      <div className="ph">
        <span>✦ Clean this SVG</span>
        <span className="sp" />
        <span className="tp">no model used</span>
      </div>
      {outcome.name === "failed" && <div className="issue">{outcome.why} Nothing was changed.</div>}
      {outcome.name === "ready" && (
        <>
          <div className="ag-tbl">
            {rows.map((row) => (
              <div key={row.id} className="ag-ln">
                <span className={`ag-sv${row.tone === "warn" ? " w" : ""}`} aria-hidden="true" />
                <span>
                  <b>{row.title}</b>
                  <small>{row.detail}</small>
                </span>
                {row.id === "title" && proposed ? (
                  <button type="button" onClick={() => setTitle(proposed)}>
                    Accept
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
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
      {outcome.name === "failed" && (
        <div className="k-ai-acts">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
