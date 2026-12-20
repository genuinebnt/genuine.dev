"use client";

import { describeCall } from "../../../lib/agent/memory";
import type { ToolCall } from "../../../lib/agent/wire";

/**
 * A change the assistant proposes, as the panel shows it (docs/redesign board 16): what it is, the words that go and the words that
 * replace them, then the buttons. The labels come from `describeCall`, so each says what pressing it does ("Publish now"), not
 * only "Accept". Nothing is applied until the owner presses the first button.
 */
export default function ProposalCard({
  call,
  busy = false,
  onAllow,
  onRefuse,
  onTryAgain,
}: {
  call: ToolCall;
  busy?: boolean;
  onAllow: () => void;
  onRefuse: () => void;
  /** Offered for a rewrite: refuses this one and asks for another. */
  onTryAgain?: () => void;
}) {
  const said = describeCall(call);
  return (
    <div className="ag-pd" role="group" aria-label={said.title}>
      <div className="h">
        <span>✦ {said.title}</span>
      </div>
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
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={busy} onClick={onAllow}>
          {said.allow}
        </button>
        <button type="button" disabled={busy} onClick={onRefuse}>
          {said.refuse}
        </button>
        {onTryAgain && said.diff && (
          <button type="button" disabled={busy} onClick={onTryAgain}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
