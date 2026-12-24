"use client";

import { describeCall } from "../../../lib/agent/memory";
import type { Asker } from "../../../lib/agent/basedOn";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import RefusedNote from "../../ui/RefusedNote";
import BasedOn from "./BasedOn";
import { useDialOnCard } from "./DialOnCard";
import OpenFindings from "./OpenFindings";
import { NOT_SENT } from "./ProposalCard";
import { useBrowserChecks } from "./useBrowserChecks";
import { useReword } from "./useReword";
import WhatChanges from "./WhatChanges";

/** A change the assistant asks to make, as its full page shows it: what it is, the words, then Allow, Edit and Leave it. */
export default function PageProposal({ call, asker, checks, unsent, onAllow, onRefuse, onAskChange }: { call: ToolCall; /** Whose suggestion it is, to say what it was based on. */ asker: Asker; checks?: Finding[]; /** The answer that did not go through, offered again. */ unsent?: "accept" | "reject"; onAllow: (words?: string) => void; onRefuse: () => void; /** Refuses this one and starts the next message with `words`. */ onAskChange: (words: string) => void }) {
  const said = describeCall(call);
  const dial = useDialOnCard(call.tool);
  const reword = useReword(call);
  const here = useBrowserChecks([reword.call])(reword.call);
  return (
    <div className="ag-prop">
      <div className="ph">
        <span className="tp" style={{ ["--c" as string]: "var(--vio)" }}>{said.title}</span>
        <span className="sp" />
        <span>{call.tool}</span>
        {dial.label}
      </div>
      {dial.opened}
      {reword.field}
      {!reword.field && <WhatChanges call={reword.call} said={said} className="quote" />}
      <BasedOn askers={[asker]} />
      <OpenFindings findings={here.finding ? [...(checks ?? []), here.finding] : checks} />
      {unsent && <RefusedNote reason={NOT_SENT} onRetry={unsent === "accept" ? () => onAllow(reword.words) : onRefuse} />}
      <div className="ag-tw">
        <button className="k-btn xs go" type="button" disabled={here.blocked || reword.empty} onClick={() => onAllow(reword.words)}>
          {said.allow}
        </button>
        {reword.button && (
          <button className="k-btn xs" type="button" onClick={reword.button.press}>
            {reword.button.text}
          </button>
        )}
        {said.change && !unsent && (
          <button className="k-btn xs" type="button" onClick={() => onAskChange(said.change!)}>
            Ask for a change
          </button>
        )}
        <button className="k-btn xs" type="button" onClick={onRefuse}>
          {said.refuse}
        </button>
      </div>
    </div>
  );
}
