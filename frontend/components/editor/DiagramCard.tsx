"use client";

import { useEffect, useState } from "react";
import { writeDiagram, type Written } from "../../lib/editor/diagramSpec";
import { Rendered } from "./Rendered";
import { useInsertAt } from "./useInsertAt";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

type State = { name: "writing" } | { name: "failed" } | { name: "done"; written: Written };

/**
 * Add a diagram for it (Agent board, "Diagram from a spec"): the model describes nodes and edges, the renderer lays them out
 * and draws them on theme tokens, and the card shows what it measured. Nothing is placed until Insert; the figure goes after
 * the paragraph, and a second press of "Write it again" asks for a different spec.
 */
export function DiagramCard({ session, source, after, onClose }: { session: EditorSession; source: string; after: number; onClose: () => void }) {
  const { renderer } = session;
  const [state, setState] = useState<State>({ name: "writing" });
  const [round, setRound] = useState(0);
  const insertAfter = useInsertAt(session, after);

  useEffect(() => {
    let cancelled = false;
    setState({ name: "writing" });
    writeDiagram(session.ask, renderer, source, () => cancelled)
      .then((written) => !cancelled && setState({ name: "done", written }))
      .catch((error) => {
        if (cancelled) return;
        session.aiFailed(error);
        setState({ name: "failed" });
      });
    return () => {
      cancelled = true;
    };
    // Starts when the card opens and on "Write it again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const insert = (block: string) => {
    if (insertAfter(block)) onClose();
  };

  const written = state.name === "done" ? state.written : null;
  const compiled = written?.ok ? written.compiled : null;
  // A colour that is faint in some theme belongs to the site's palette, so those findings are one row rather than one per theme.
  const problems = compiled?.compiled.problems ?? [];
  const faint = problems.filter((problem) => problem.message.includes("theme"));
  const checks = problems.filter((problem) => !problem.message.includes("theme"));
  return (
    <div className="ag-cardx" role="group" aria-label="Add a diagram">
      <ResultHead title="✦ Diagram" line={state.name === "writing" ? "writing" : written?.ok ? "ready to insert" : "could not be drawn"} finished={state.name === "failed"}>
        <span className="tp">drawn by the renderer</span>
      </ResultHead>
      {state.name === "writing" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <p className="sub" role="status">
            Describing the nodes and edges
          </p>
        </>
      )}
      {state.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {written && !written.ok && (
        <div className="issue">
          The spec could not be drawn after {written.tries} tries: {written.problems.join("; ")}. Nothing was changed.
        </div>
      )}
      {compiled && (
        <>
          <div className="ag-diag">
            <Rendered proposed markdown={compiled.block} />
          </div>
          <div className="ag-tbl">
            <div className="ag-ln">
              <span className="ag-sv" aria-hidden="true" />
              <span>
                <b>
                  {compiled.compiled.nodes.length} nodes · {compiled.compiled.edges.length} edges
                </b>
                <small>
                  {compiled.compiled.width} by {compiled.compiled.height}
                  {written && written.ok && written.tries > 1 ? ` · fixed after ${written.tries - 1} ${written.tries === 2 ? "correction" : "corrections"}` : ""}
                </small>
              </span>
              <span />
            </div>
            {checks.map((problem) => (
              <div key={problem.message} className="ag-ln">
                <span className={`ag-sv ${problem.severity === "error" ? "b" : "w"}`} aria-hidden="true" />
                <span>
                  <b>{problem.severity === "error" ? "Needs a fix" : "Check this"}</b>
                  <small>{problem.message}</small>
                </span>
                <span />
              </div>
            ))}
            {faint.length > 0 && (
              <div className="ag-ln">
                <span className="ag-sv w" aria-hidden="true" />
                <span>
                  <b>Faint in some themes</b>
                  <small>{faint.map((problem) => problem.message).join(" · ")}</small>
                </span>
                <span />
              </div>
            )}
          </div>
          <div className="k-ai-acts">
            <button className="go" type="button" onClick={() => insert(compiled.block)}>
              Insert after the paragraph
            </button>
            <button type="button" onClick={() => setRound((n) => n + 1)}>
              Write it again
            </button>
            <button type="button" onClick={onClose}>
              Discard
            </button>
          </div>
        </>
      )}
      {(state.name === "failed" || (written && !written.ok)) && (
        <div className="k-ai-acts">
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
