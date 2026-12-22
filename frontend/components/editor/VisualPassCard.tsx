"use client";

import { useDeferredValue } from "react";
import { useEditorState } from "@tiptap/react";
import type { Check } from "../../lib/editor/checks";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";
import { countCandidates, acceptLabel } from "./useVisualPass";
import { Working } from "../admin/assistant/Progress";

/**
 * The visual pass, as one quiet card in Checks (Editor board, "visual pass, split into a series"): at most three places where
 * a richer block would help, each a before-and-after to take or skip, then a diagram and a cover suggestion. It only runs when
 * the author asks, and nothing changes until a place is taken.
 */
export function VisualPassCard({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
  const { editor, renderer, visualPass, checks, aiModel, composer } = session;
  const { state } = visualPass;
  const doc = useDeferredValue(useEditorState({ editor, selector: ({ editor: e }) => e?.state.doc ?? null }));
  const waiting = state.phase === "idle" && doc ? countCandidates(doc, renderer) : 0;
  const coverCheck = checks.find((check) => check.id === "cover");

  const draftDiagram = (heading: string, to: number) =>
    void composer.run(
      `Write a diagram for the section “${heading}”: a :::flow block if it is boxes and arrows, a :::mermaid block for a sequence or a state chart, otherwise a small :::diagram SVG. Use only what the section says. Answer with the diagram only.`,
      { mode: "insert", from: to, to },
    );

  const chip =
    state.phase === "working"
      ? { text: "looking", tone: "var(--vio)" }
      : state.phase === "failed"
        ? { text: "failed", tone: "var(--bad)" }
        : state.phase === "ready"
          ? state.places.length === 0 && !state.diagram
            ? { text: "nothing to add", tone: "var(--grn)" }
            : { text: `${state.places.length} place${state.places.length === 1 ? "" : "s"}`, tone: "var(--vio)" }
          : null;

  return (
    <div className="ag-cardx ed-vpass" role="group" aria-label="Visual pass">
      <div className="ph">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        <span>Visual pass</span>
        <span className="sp" />
        {chip && (
          <span className="tp" style={{ "--c": chip.tone } as React.CSSProperties}>
            {chip.text}
          </span>
        )}
      </div>

      {state.phase === "idle" && (
        <>
          <p className="sub">
            {waiting > 0
              ? `${waiting} block${waiting === 1 ? "" : "s"} could read better as something richer. The assistant looks at those and picks at most three. Nothing changes until you accept.`
              : "No list or paragraph looks like it needs a richer block. The assistant can still check for a missing diagram."}
          </p>
          <div className="k-ai-acts">
            <button type="button" className="go" disabled={!aiModel} onClick={() => void visualPass.run()}>
              Look for richer blocks
            </button>
          </div>
        </>
      )}

      {state.phase === "working" && (
        <>
          <Working label="Looking at the blocks the editor picked" />
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <div className="k-ai-acts">
            <button type="button" onClick={visualPass.reset}>
              Stop
            </button>
          </div>
        </>
      )}

      {state.phase === "failed" && (
        <>
          <p className="sub" role="alert">
            {state.message} Nothing changed.
          </p>
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={() => void visualPass.run()}>
              Try again
            </button>
            <button type="button" onClick={visualPass.reset}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "ready" && (
        <>
          <p className="sub">
            {state.places.length === 0 && !state.diagram
              ? `No block here would read better than it does. Looked at ${state.looked} block${state.looked === 1 ? "" : "s"}.`
              : `Looked at ${state.looked} blocks with the editor’s own rules, then asked the assistant about ${state.asked}. Nothing changes until you accept.`}
          </p>
          {state.places.map((place, index) => (
            <div key={place.id} className="ed-vp">
              <div className="top">
                <span>
                  Place {index + 1} · after “{place.heading}”
                </span>
                <span className="sp" />
                {place.outcome ? (
                  <span className="tp" style={{ "--c": place.outcome === "used" ? "var(--grn)" : "var(--dim)" } as React.CSSProperties}>
                    {place.outcome === "used" ? "used" : place.outcome === "never" ? "never again" : "skipped"}
                  </span>
                ) : (
                  <span className="tp" style={{ "--c": place.report.meaning.dropped.length === 0 ? "var(--grn)" : "var(--warn)" } as React.CSSProperties}>
                    {place.report.meaning.dropped.length === 0 ? "same words" : `${place.report.meaning.dropped.length} dropped`}
                  </span>
                )}
              </div>
              {!place.outcome && place.shown && (
                <div className="pv">
                  <Rendered proposed markdown={place.markdown} />
                </div>
              )}
              <p className="sub">
                {place.why.replace(/\.$/, "")}.{" "}
                {!place.outcome && !place.shown && (
                  <button type="button" className="k-chip sm" onClick={() => visualPass.toggle(place.id)}>
                    Show
                  </button>
                )}
              </p>
              {!place.outcome && place.shown && (
                <div className="k-ai-acts">
                  <button type="button" className="go" onClick={() => visualPass.use(place.id)}>
                    {acceptLabel(place.kind)}
                  </button>
                  <button type="button" onClick={() => visualPass.skip(place.id)}>
                    Skip
                  </button>
                  <button type="button" onClick={() => visualPass.never(place.id)} data-tip="Never suggest this one">
                    Never
                  </button>
                </div>
              )}
            </div>
          ))}
          {(state.diagram || coverCheck) && (
            <div className="ed-md">
              {state.diagram && (
                <>
                  <b>Diagram</b>
                  <span>
                    Under “{state.diagram.heading}”: {state.diagram.why}.{" "}
                    <button type="button" className="k-chip sm" disabled={!aiModel} onClick={() => draftDiagram(state.diagram!.heading, state.diagram!.to)}>
                      Draft it
                    </button>
                  </span>
                </>
              )}
              {coverCheck && (
                <>
                  <b>Cover</b>
                  <span>
                    No cover is chosen yet.{" "}
                    <button type="button" className="k-chip sm" onClick={() => onAction(coverCheck)}>
                      Choose one
                    </button>
                  </span>
                </>
              )}
            </div>
          )}
          <div className="k-ai-acts">
            <button type="button" onClick={() => void visualPass.run()}>
              Look again
            </button>
            <button type="button" onClick={visualPass.reset}>
              Close
            </button>
          </div>
        </>
      )}
    </div>
  );
}
