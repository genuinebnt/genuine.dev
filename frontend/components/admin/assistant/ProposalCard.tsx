"use client";

import { describeCall } from "../../../lib/agent/memory";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import RefusedNote from "../../ui/RefusedNote";
import OpenFindings from "./OpenFindings";
import { useDiagramGate } from "./useDiagramGate";

/** Why an answer is asked for again when the server gave no reason. */
export const NOT_SENT = "Your answer did not arrive";

/**
 * A change the assistant proposes, as the panel shows it (docs/redesign board 16): what it is, the words that go and the words that
 * replace them, then Accept, Reject and Try again. The board's words are kept; hovering Accept says what it does exactly
 * ("Publish now", from `describeCall`). Nothing is applied until the owner presses Accept.
 */
export default function ProposalCard({
  call,
  findings,
  unsent,
  stages = false,
  onAllow,
  onRefuse,
  onTryAgain,
}: {
  call: ToolCall;
  /** What the checker could not get fixed, shown above the buttons. */
  findings?: Finding[];
  /** The answer that did not go through, offered again. */
  unsent?: { answer: "accept" | "reject"; reason?: string };
  /** An edit to a live post: accepting saves nothing, it leaves the edit in the editor. */
  stages?: boolean;
  onAllow: () => void;
  onRefuse: () => void;
  /** Offered for a rewrite: refuses this one and asks for another. */
  onTryAgain?: () => void;
}) {
  const said = describeCall(call);
  const diagrams = useDiagramGate([call])(call);
  return (
    <div className="ag-pd" role="group" aria-label={said.title}>
      <div className="h">{said.title}</div>
      {said.detail && call.tool !== said.detail && <p className="q">{said.detail}</p>}
      {said.diff && (
        <p className="q" aria-label="The change">
          {said.diff.map((part, index) =>
            part.op === "keep" ? (
              <span key={index}>{part.text}</span>
            ) : (
              <span key={index} className={part.op === "del" ? "ai-del" : "ai-ins"}>
                {part.text}
              </span>
            ),
          )}
        </p>
      )}
      <OpenFindings findings={diagrams.finding ? [...(findings ?? []), diagrams.finding] : findings} />
      {unsent && <RefusedNote reason={unsent.reason ?? NOT_SENT} onRetry={unsent.answer === "accept" ? onAllow : onRefuse} />}
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={diagrams.blocked} data-tip={stages ? "Leave it in the editor for you to save" : said.allow} onClick={onAllow}>
          {stages ? "Stage in editor" : "Accept"}
        </button>
        <button type="button" data-tip={said.refuse} onClick={onRefuse}>
          Reject
        </button>
        {onTryAgain && said.diff && !unsent && (
          <button type="button" onClick={onTryAgain}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
