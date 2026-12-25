"use client";

import { useEffect, useRef } from "react";
import { describeCall } from "../../../lib/agent/memory";
import type { Asker } from "../../../lib/agent/basedOn";
import type { Finding, ToolCall } from "../../../lib/agent/wire";
import { pressed } from "../../../lib/search/rowActions";
import { KeyHint } from "../../KeyHint";
import RefusedNote from "../../ui/RefusedNote";
import BasedOn from "./BasedOn";
import { useDialOnCard } from "./DialOnCard";
import OpenFindings from "./OpenFindings";
import { useBrowserChecks } from "./useBrowserChecks";
import { useReword } from "./useReword";
import OrAs from "./OrAs";
import type { BlockPlace } from "./useBlockPlaces";
import WhatChanges from "./WhatChanges";

/** Why an answer is asked for again when the server gave no reason. */
export const NOT_SENT = "Your answer did not arrive";

/** Where a change to a live or scheduled post goes. */
export const LIVE_POST = "This post is live. Accepting puts the change in its pending changes; readers see it when you publish them.";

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
  live = false,
  editable = true,
  inChat = true,
  title,
  byKey = false,
  place,
  onAllow,
  onRefuse,
  onTryAgain,
  onAskChange,
}: {
  call: ToolCall;
  /** Whose suggestion it is, to say what it was based on. */
  asker: Asker;
  /** What the checker could not get fixed, shown above the buttons. */
  findings?: Finding[];
  /** The answer that did not go through, offered again. */
  unsent?: { answer: "accept" | "reject"; reason?: string };
  /** The post is live or scheduled: the change goes into its pending changes. */
  live?: boolean;
  /** False where the change is kept in a place that takes no other words. */
  editable?: boolean;
  /** False for a routine's change and one left in the inbox, which wait for a yes whatever the dial says. */
  inChat?: boolean;
  /** What it is, where the place can say it better than the call does. */
  title?: string;
  /** ⌘↵ accepts it, in a place where no other card waits and the keys mean nothing else. */
  byKey?: boolean;
  /** The change is one new block: the card is that block, drawn, with where it goes on its button. */
  place?: BlockPlace;
  /** `words` are the owner's, when they edited the change first. */
  onAllow: (words?: string) => void;
  onRefuse: () => void;
  /** Offered for a rewrite: refuses this one and asks for another. */
  onTryAgain?: () => void;
  /** Refuses this one and starts the next message with `words`, for the owner to say what should be different. */
  onAskChange?: (words: string) => void;
}) {
  const said = describeCall(call);
  const change = said.change ?? (place && `Change the ${place.label.toLowerCase()}: `);
  const reword = useReword(call, editable);
  const dial = useDialOnCard(call.tool);
  const checks = useBrowserChecks([reword.call])(reword.call);
  const blocked = checks.blocked || reword.empty;
  const accept = useRef(() => undefined as void);
  useEffect(() => {
    accept.current = () => void (!blocked && onAllow(reword.words));
  });
  useEffect(() => {
    if (!byKey) return;
    const onKey = (event: KeyboardEvent) => {
      if (!pressed("⌘↵", event) || event.repeat) return;
      event.preventDefault();
      accept.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [byKey]);
  return (
    <div className={place ? "ag-pd ag-place" : "ag-pd"} role="group" aria-label={title ?? said.title}>
      <div className="h">
        <span>{place?.label ?? title ?? said.title}</span>
        {place && <small>{place.from}</small>}
        {inChat && dial.label}
      </div>
      {inChat && dial.opened}
      {reword.field}
      {!reword.field && <WhatChanges call={reword.call} said={said} className="q" block={place?.name} />}
      {live && <p className="note">{LIVE_POST}</p>}
      <BasedOn askers={[asker]} />
      <OpenFindings findings={checks.finding ? [...(findings ?? []), checks.finding] : findings} />
      {unsent && <RefusedNote reason={unsent.reason ?? NOT_SENT} onRetry={unsent.answer === "accept" ? () => onAllow(reword.words) : onRefuse} />}
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={blocked} data-tip={said.allow} onClick={() => onAllow(reword.words)}>
          {place?.insert ?? said.accept ?? "Accept"}
          {byKey && (
            <>
              <KeyHint>⌘</KeyHint>
              <KeyHint>↵</KeyHint>
            </>
          )}
        </button>
        {reword.button && (
          <button type="button" onClick={reword.button.press}>
            {reword.button.text}
          </button>
        )}
        <button type="button" data-tip={said.refuse} onClick={onRefuse}>
          Reject
        </button>
        {onAskChange && change && !unsent && (
          <button type="button" onClick={() => onAskChange(change)}>
            Ask for a change
          </button>
        )}
        {onTryAgain && said.diff && !unsent && (
          <button type="button" onClick={onTryAgain}>
            Try again
          </button>
        )}
        {place && !unsent && <OrAs name={place.name} onPick={place.onAs} />}
      </div>
    </div>
  );
}
