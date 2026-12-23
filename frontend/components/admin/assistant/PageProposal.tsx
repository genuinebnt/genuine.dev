"use client";

import { describeCall } from "../../../lib/agent/memory";
import type { Asker } from "../../../lib/agent/basedOn";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import RefusedNote from "../../ui/RefusedNote";
import BasedOn from "./BasedOn";
import OpenFindings from "./OpenFindings";
import { NOT_SENT } from "./ProposalCard";
import { useDiagramGate } from "./useDiagramGate";
import { useReword } from "./useReword";

/** A change the assistant asks to make, as its full page shows it: what it is, the words, then Allow, Edit and Leave it. */
export default function PageProposal({ call, asker, checks, unsent, onAllow, onRefuse }: { call: ToolCall; /** Whose suggestion it is, to say what it was based on. */ asker: Asker; checks?: Finding[]; /** The answer that did not go through, offered again. */ unsent?: "accept" | "reject"; onAllow: (words?: string) => void; onRefuse: () => void }) {
  const said = describeCall(call);
  const reword = useReword(call);
  const diagrams = useDiagramGate([reword.call])(reword.call);
  return (
    <div className="ag-prop">
      <div className="ph">
        <span className="tp" style={{ ["--c" as string]: "var(--vio)" }}>{said.title}</span>
        <span className="sp" />
        <span>{call.tool}</span>
      </div>
      {reword.field}
      {!reword.field && said.detail && call.tool !== said.detail && <p className="quote">{said.detail}</p>}
      {!reword.field && said.diff && (
        <p className="quote" aria-label="The change">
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
      <BasedOn askers={[asker]} />
      <OpenFindings findings={diagrams.finding ? [...(checks ?? []), diagrams.finding] : checks} />
      {unsent && <RefusedNote reason={NOT_SENT} onRetry={unsent === "accept" ? () => onAllow(reword.words) : onRefuse} />}
      <div className="ag-tw">
        <button className="k-btn xs go" type="button" disabled={diagrams.blocked || reword.empty} onClick={() => onAllow(reword.words)}>
          {said.allow}
        </button>
        {reword.button && (
          <button className="k-btn xs" type="button" onClick={reword.button.press}>
            {reword.button.text}
          </button>
        )}
        <button className="k-btn xs" type="button" onClick={onRefuse}>
          {said.refuse}
        </button>
      </div>
    </div>
  );
}
