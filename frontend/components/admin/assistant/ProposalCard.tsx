"use client";

import { describeCall } from "../../../lib/agent/memory";
import type { Asker } from "../../../lib/agent/basedOn";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import Disclosure from "../../ui/Disclosure";
import RefusedNote from "../../ui/RefusedNote";
import BasedOn from "./BasedOn";
import OpenFindings from "./OpenFindings";
import RedrawnPair from "./RedrawnPair";
import { useDiagramGate } from "./useDiagramGate";
import { useRedrawn } from "./useRedrawn";
import { useReword } from "./useReword";

/** Why an answer is asked for again when the server gave no reason. */
export const NOT_SENT = "Your answer did not arrive";

/**
 * A change the assistant proposes, as the panel shows it (docs/redesign board 16): what it is, the words that go and the words that
 * replace them, then Accept, Reject and Try again. The board's words are kept; hovering Accept says what it does exactly
 * ("Publish now", from `describeCall`). Nothing is applied until the owner presses Accept.
 */
export default function ProposalCard({
  call,
  asker,
  findings,
  unsent,
  stages = false,
  editable = true,
  onAllow,
  onRefuse,
  onTryAgain,
}: {
  call: ToolCall;
  /** Whose suggestion it is, to say what it was based on. */
  asker: Asker;
  /** What the checker could not get fixed, shown above the buttons. */
  findings?: Finding[];
  /** The answer that did not go through, offered again. */
  unsent?: { answer: "accept" | "reject"; reason?: string };
  /** An edit to a live post: accepting saves nothing, it leaves the edit in the editor. */
  stages?: boolean;
  /** False where the change is kept in a place that takes no other words. */
  editable?: boolean;
  /** `words` are the owner's, when they edited the change first. */
  onAllow: (words?: string) => void;
  onRefuse: () => void;
  /** Offered for a rewrite: refuses this one and asks for another. */
  onTryAgain?: () => void;
}) {
  const said = describeCall(call);
  const reword = useReword(call, editable);
  const diagrams = useDiagramGate([reword.call])(reword.call);
  const drawings = useRedrawn(reword.field ? null : reword.call);
  const change = said.diff && (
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
  );
  return (
    <div className="ag-pd" role="group" aria-label={said.title}>
      <div className="h">{said.title}</div>
      {reword.field}
      {!reword.field && said.detail && call.tool !== said.detail && <p className="q">{said.detail}</p>}
      {drawings.map((drawing, index) => (
        <RedrawnPair key={index} {...drawing} />
      ))}
      {!reword.field && change && (drawings.length > 0 ? <Disclosure title="What it is written as">{change}</Disclosure> : change)}
      <BasedOn askers={[asker]} />
      <OpenFindings findings={diagrams.finding ? [...(findings ?? []), diagrams.finding] : findings} />
      {unsent && <RefusedNote reason={unsent.reason ?? NOT_SENT} onRetry={unsent.answer === "accept" ? () => onAllow(reword.words) : onRefuse} />}
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={diagrams.blocked || reword.empty} data-tip={stages ? "Leave it in the editor for you to save" : said.allow} onClick={() => onAllow(reword.words)}>
          {stages ? "Stage in editor" : "Accept"}
        </button>
        {reword.button && (
          <button type="button" onClick={reword.button.press}>
            {reword.button.text}
          </button>
        )}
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
