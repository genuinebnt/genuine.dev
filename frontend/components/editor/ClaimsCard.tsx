"use client";

import { useRef, useState, type CSSProperties } from "react";
import { runAction } from "../../lib/actions/registry";
import { blockOfClaim, CLAIM_LABEL, citesPage, isPageAddress } from "../../lib/editor/claims";
import { hostOf, NO_SOURCE_CHIP, VERDICT_CHIP, VERDICT_RANK, verdictLine, type ClaimVerdict } from "../../lib/editor/claimVerdicts";
import type { ExtractedClaim } from "../../lib/editor/renderWasm";
import { CODE_CLAIMS_PROMPT } from "../../lib/editor/tools";
import { blankReference, REFERENCE_LIMITS } from "../../lib/references";
import { QUOTE_LIMITS } from "../../lib/textQuote";
import FillBar from "../ui/FillBar";
import { readSources } from "./evidence";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import ErrorNote from "../ui/ErrorNote";

/**
 * Claims and sources (Editor assist board 8): every figure, date, version, quote and "studies show" in the draft,
 * and, once you press Check, what each cited page says about it, shown as the page's own sentence. Only addresses the
 * draft already links are read. Verdicts stay in Checks as notes on their blocks; nothing is edited here.
 */
export function ClaimsCard({ session }: { session: EditorSession }) {
  const { editor, rendered, claimVerdicts, assistant, sendChat } = session;
  const claims = rendered?.claims ?? [];
  const [running, setRunning] = useState<{ done: number; total: number; host: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const stop = useRef(false);
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  const readable = claims.filter(citesPage);
  const unsourced = claims.filter((claim) => claim.cited.length === 0);

  async function check() {
    stop.current = false;
    setFailed(null);
    const failure = await readSources(session, readable, {
      onStep: (done, claim) => setRunning({ done, total: readable.length, host: hostOf(claim.cited.find(isPageAddress) ?? "") }),
      stopped: () => stop.current,
    });
    setFailed(failure);
    setRunning(null);
  }

  function addSource(claim: ExtractedClaim, verdict: ClaimVerdict) {
    if (!verdict.source || !/^https?:\/\//.test(verdict.source) || added.has(claim.id)) return;
    const rows = session.fields.references;
    if (rows.length >= REFERENCE_LIMITS.count) return;
    const source = { ...blankReference(), title: hostOf(verdict.source), url: verdict.source, cite: { quote: claim.text.slice(0, QUOTE_LIMITS.quote) } };
    runAction("editor.setFields", { fields: { references: [...rows, source] } });
    setAdded((current) => new Set(current).add(claim.id));
  }

  const goTo = (claim: ExtractedClaim) => {
    const at = editor ? blockOfClaim(editor.state.doc, claim) : null;
    if (at) runAction("editor.goTo", { pos: at.pos });
  };

  const ordered = [...claims].sort((a, b) => rank(claimVerdicts[a.id]) - rank(claimVerdicts[b.id]) || a.paragraph - b.paragraph);
  const checked = claims.filter((claim) => claimVerdicts[claim.id]).length;

  return (
    <div className="ag-cardx" role="group" aria-label="Claims and sources">
      <ResultHead title={`✦ Claims · ${claims.length} found`} line={running ? `reading ${running.done + 1} of ${running.total}` : unsourced.length ? `${unsourced.length} without a source` : claims.length ? "every claim names a source" : "nothing to check"} finished={!running && unsourced.length === 0 && readable.every((claim) => claimVerdicts[claim.id])}>
        {checked > 0 && <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>{checked} read</span>}
      </ResultHead>
      {claims.length === 0 ? (
        <p className="sub">No figure, date, version, quote or “studies show” in this draft, so there is nothing to check.</p>
      ) : (
        <p className="sub">
          {readable.length} cite{readable.length === 1 ? "s" : ""} a page · {unsourced.length} cite{unsourced.length === 1 ? "s" : ""} nothing. Checking reads the pages your draft links, nothing else.
        </p>
      )}
      {running && (
        <>
          <p className="sub" role="status">
            Reading {running.host || "the page"} · {running.done + 1} of {running.total}
          </p>
          <FillBar fraction={null} />
        </>
      )}
      {failed && (
        <ErrorNote>
          {failed}
        </ErrorNote>
      )}
      {ordered.length > 0 && (
        <div className="ag-tbl">
          {ordered.map((claim) => {
            const verdict = claimVerdicts[claim.id];
            const chip = verdict ? VERDICT_CHIP[verdict.verdict] : claim.cited.length === 0 ? NO_SOURCE_CHIP : null;
            const at = editor ? blockOfClaim(editor.state.doc, claim) : null;
            return (
              <div key={claim.id} className="ag-ln">
                <span className={`ag-sv ${verdict ? DOT[verdict.verdict] : claim.cited.length === 0 ? "w" : "i"}`} aria-hidden="true" />
                <span>
                  <b>“{claim.text.length > 110 ? `${claim.text.slice(0, 110)}…` : claim.text}”</b>
                  <small>
                    {at ? `block ${at.block} · ` : ""}
                    {CLAIM_LABEL[claim.kind].toLowerCase()} · {verdict ? verdictLine(verdict) : claim.cited.length === 0 ? "cites nothing, so there is nothing to read" : "not checked yet"}
                  </small>
                  <small>
                    {at && (
                      <button type="button" className="k-btn xs" onClick={() => goTo(claim)}>
                        Go to
                      </button>
                    )}
                    {verdict?.verdict === "supported" && verdict.source && /^https?:\/\//.test(verdict.source) && !added.has(claim.id) && (
                      <>
                        {at ? " · " : ""}
                        <button type="button" className="k-btn xs" onClick={() => addSource(claim, verdict)}>
                          Add the source as a reference
                        </button>
                      </>
                    )}
                    {added.has(claim.id) && " · added to References"}
                  </small>
                </span>
                {chip && (
                  <span className="tp" style={{ "--c": chip.tone } as CSSProperties}>
                    {chip.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="k-ai-acts">
        {running ? (
          <button type="button" onClick={() => (stop.current = true)}>
            Stop
          </button>
        ) : (
          <button className="go" type="button" disabled={readable.length === 0} onClick={() => void check()}>
            {checked > 0 ? "Check again" : `Check ${readable.length} cited page${readable.length === 1 ? "" : "s"}`}
          </button>
        )}
        <button type="button" disabled={!session.aiModel || assistant.busy} data-tip="The model reads the claims against your code and answers in the conversation below" onClick={() => void sendChat(CODE_CLAIMS_PROMPT.prompt, CODE_CLAIMS_PROMPT.label)}>
          ✦ Read the code too
        </button>
      </div>
    </div>
  );
}

const rank = (verdict: ClaimVerdict | undefined) => (verdict ? VERDICT_RANK[verdict.verdict] : 4);
const DOT: Record<ClaimVerdict["verdict"], string> = { supported: "", contradicted: "b", unsupported: "w", unverifiable: "i" };
