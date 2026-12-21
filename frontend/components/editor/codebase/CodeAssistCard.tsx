"use client";

import { diffWords } from "../../../lib/editor/wordDiff";
import type { CodeProposal } from "./useCodeAssist";

interface CodeAssistCardProps {
  proposal: CodeProposal;
  /** The file's text now: a proposal for lines the author has since edited is stale. */
  currentText: string;
  onAccept: () => void;
  onReject: () => void;
  onRetry: () => void;
}

/** The assistant's proposal for a selection in a code project file, as a diff to accept (board "Editor · select anything, states and places"). */
export function CodeAssistCard({ proposal, currentText, onAccept, onReject, onRetry }: CodeAssistCardProps) {
  if (proposal.phase === "working") {
    return (
      <div className="cpe-assist" role="status" aria-live="polite">
        <div className="hd"><b>✦ {proposal.label}</b><span className="sp" /><span className="k-chip">working</span></div>
        <p className="why">Reading the lines you selected…</p>
        <div className="acts"><button type="button" onClick={onReject}>Cancel</button></div>
      </div>
    );
  }
  if (proposal.phase === "failed") {
    return (
      <div className="cpe-assist" role="alert">
        <div className="hd"><b>✦ {proposal.label}</b><span className="sp" /><span className="k-chip bad">failed</span></div>
        <p className="why">{proposal.message}. Your code is unchanged.</p>
        <div className="acts"><button type="button" onClick={onRetry}>Try again</button><button type="button" onClick={onReject}>Close</button></div>
      </div>
    );
  }
  const stale = currentText.slice(proposal.from, proposal.to) !== proposal.original;
  const unchanged = proposal.proposed === proposal.original;
  const ops = diffWords(proposal.original, proposal.proposed);
  return (
    <div className="cpe-assist" role="group" aria-label={`${proposal.label}: proposed change`}>
      <div className="hd">
        <b>✦ {proposal.label}</b>
        <span className="sp" />
        {stale && <span className="k-chip warn">you edited these lines</span>}
        {proposal.warning && <span className="k-chip warn">needs a look</span>}
      </div>
      {unchanged ? (
        <p className="why">Nothing to change in these lines.</p>
      ) : (
        <pre className="df">
          {ops.map((op, index) => (op.op === "del" ? <del key={index}>{op.text}</del> : op.op === "ins" ? <ins key={index}>{op.text}</ins> : <span key={index}>{op.text}</span>))}
        </pre>
      )}
      {proposal.warning && <p className="why">{proposal.warning}</p>}
      <div className="acts">
        <button type="button" className="go" disabled={stale || unchanged} onClick={onAccept}>Accept</button>
        <button type="button" onClick={onReject}>Reject</button>
        <button type="button" onClick={onRetry}>Try again</button>
      </div>
    </div>
  );
}
