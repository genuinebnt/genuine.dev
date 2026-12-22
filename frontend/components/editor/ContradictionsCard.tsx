"use client";

import { useState, type CSSProperties } from "react";
import { adminCompareClaims } from "../../lib/admin/client";
import { blockOfClaim } from "../../lib/editor/claims";
import { byStanding, comparisonLine, STANDING_CHIP, type CompareReport } from "../../lib/editor/contradictions";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

/**
 * Check against my other posts (Editor assist board 8): the draft's claims put next to the ones in your other published
 * posts. The server picks sentences about the same thing with a different figure; a model, when there is one, says
 * whether they really disagree and must quote the words from both. Each pair is shown with both sentences. Nothing is
 * edited here, and a pair is only called a disagreement when words from both sentences back it.
 */
export function ContradictionsCard({ session }: { session: EditorSession }) {
  const { editor, rendered, comparisons, setComparisons } = session;
  const [report, setReport] = useState<CompareReport | null>(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function check() {
    setRunning(true);
    setFailed(null);
    try {
      const found = await adminCompareClaims(session.markdown(), session.initial.slug);
      setReport(found);
      setComparisons(found.comparisons);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : "The check could not run. Try again in a moment.");
    } finally {
      setRunning(false);
    }
  }

  const goTo = (claimId: string) => {
    const claim = rendered?.claims.find((candidate) => candidate.id === claimId);
    const at = editor && claim ? blockOfClaim(editor.state.doc, claim) : null;
    if (editor && at) editor.chain().focus().setTextSelection(Math.min(at.pos + 1, editor.state.doc.content.size)).scrollIntoView().run();
  };

  const ordered = [...comparisons].sort(byStanding);

  return (
    <div className="ag-cardx" role="group" aria-label="Check against my other posts">
      <ResultHead title="✦ Against your other posts" line={running ? "comparing" : report ? (ordered.length ? `${ordered.length} to look at` : "nothing disagrees") : failed ? "no answer" : "not checked yet"} finished={!running && report !== null && ordered.length === 0}>
        {report && <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>{report.weighed} weighed</span>}
      </ResultHead>
      {!report && !running && !failed && (
        <p className="sub">Looks for a figure, date or version in this draft that another published post of yours gives differently. Only the claims are compared; nothing is changed.</p>
      )}
      {running && (
        <p className="sub" role="status">
          Comparing with your published posts
        </p>
      )}
      {failed && (
        <p className="issue" role="alert">
          {failed}
        </p>
      )}
      {report && ordered.length === 0 && (
        <p className="sub">
          {report.weighed === 0
            ? "No other published post says something about the same thing with a different figure."
            : `${report.weighed} similar sentence${report.weighed === 1 ? "" : "s"} found and none of them disagree.`}
        </p>
      )}
      {report && ordered.length > 0 && !report.judged && (
        <p className="sub">No assistant is set up, so these are only pairs that look alike with different figures. You decide.</p>
      )}
      {ordered.length > 0 && (
        <div className="ag-tbl">
          {ordered.map((found) => {
            const chip = STANDING_CHIP[found.standing];
            return (
              <div key={`${found.claim}-${found.post_slug}-${found.theirs}`} className="ag-ln">
                <span className={`ag-sv ${found.standing === "contradicts" ? "b" : "w"}`} aria-hidden="true" />
                <span>
                  <b>This draft: “{found.mine}”</b>
                  <small>
                    {found.post_title}: “{found.theirs}”
                  </small>
                  <small>{comparisonLine(found)}</small>
                  <small>
                    <button type="button" className="k-btn xs" onClick={() => goTo(found.claim)}>
                      Go to
                    </button>
                    {" · "}
                    <a className="k-btn xs" href={`/admin/edit/${encodeURIComponent(found.post_slug)}`} target="_blank" rel="noreferrer">
                      Open that post
                    </a>
                  </small>
                </span>
                <span className="tp" style={{ "--c": chip.tone } as CSSProperties}>
                  {chip.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={running} onClick={() => void check()}>
          {report ? "Check again" : "Check against my other posts"}
        </button>
      </div>
    </div>
  );
}
