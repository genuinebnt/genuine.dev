"use client";

import { diffWords } from "../../lib/editor/wordDiff";
import { Working } from "../admin/assistant/Progress";

/** A proposed replacement of one stretch of a text, held until the author accepts or rejects it. */
export type TextProposal =
  | { phase: "working"; label: string }
  | { phase: "failed"; label: string; message: string }
  | {
      phase: "ready";
      label: string;
      from: number;
      to: number;
      /** What the range held when the question was asked; a range that holds something else now is stale. */
      original: string;
      /** One answer, or the three versions of Suggest. */
      versions: string[];
      chosen: number;
      warning: string | null;
    };

interface TextProposalCardProps {
  proposal: TextProposal;
  /** The text now: a proposal for a range the author has since edited is stale. */
  currentText: string;
  onAccept: () => void;
  onReject: () => void;
  onRetry: () => void;
  onChoose?: (index: number) => void;
  className: string;
}

const LETTERS = ["A", "B", "C"];

/**
 * The assistant's proposal for a selection in a plain text surface (a code project file, the Markdown view) as a word diff
 * to accept (board "Editor · select anything, states and places"). Nothing is written until Accept.
 */
export function TextProposalCard({ proposal, currentText, onAccept, onReject, onRetry, onChoose, className }: TextProposalCardProps) {
  if (proposal.phase === "working") {
    return (
      <div className={className} role="status" aria-live="polite">
        <div className="hd"><b>✦ {proposal.label}</b><span className="sp" /><span className="k-chip">working</span></div>
        <Working label="Reading what you selected" />
        <div className="acts"><button type="button" onClick={onReject}>Cancel</button></div>
      </div>
    );
  }
  if (proposal.phase === "failed") {
    return (
      <div className={className} role="alert">
        <div className="hd"><b>✦ {proposal.label}</b><span className="sp" /><span className="k-chip bad">failed</span></div>
        <p className="why">{proposal.message}. Nothing was changed.</p>
        <div className="acts"><button type="button" onClick={onRetry}>Try again</button><button type="button" onClick={onReject}>Close</button></div>
      </div>
    );
  }
  const proposed = proposal.versions[proposal.chosen] ?? "";
  const stale = currentText.slice(proposal.from, proposal.to) !== proposal.original;
  const unchanged = proposed === proposal.original;
  const several = proposal.versions.length > 1;
  const ops = diffWords(proposal.original, proposed);
  return (
    <div className={className} role="group" aria-label={`${proposal.label}: proposed change`}>
      <div className="hd">
        <b>✦ {proposal.label}</b>
        <span className="sp" />
        {stale && <span className="k-chip warn">you edited this</span>}
        {proposal.warning && <span className="k-chip warn">needs a look</span>}
      </div>
      {several && (
        <div className="acts" role="radiogroup" aria-label="Versions">
          {proposal.versions.map((_, index) => (
            <button key={index} type="button" role="radio" aria-checked={index === proposal.chosen} className={index === proposal.chosen ? "go" : undefined} onClick={() => onChoose?.(index)}>
              {LETTERS[index]}
            </button>
          ))}
        </div>
      )}
      {unchanged ? (
        <p className="why">Nothing to change here.</p>
      ) : (
        <pre className="df">
          {ops.map((op, index) => (op.op === "del" ? <del key={index}>{op.text}</del> : op.op === "ins" ? <ins key={index}>{op.text}</ins> : <span key={index}>{op.text}</span>))}
        </pre>
      )}
      {proposal.warning && <p className="why">{proposal.warning}</p>}
      <div className="acts">
        <button type="button" className="go" disabled={stale || unchanged} onClick={onAccept}>
          {several ? `Use ${LETTERS[proposal.chosen]}` : "Accept"}
        </button>
        <button type="button" onClick={onReject}>Reject</button>
        <button type="button" onClick={onRetry}>Try again</button>
      </div>
    </div>
  );
}
