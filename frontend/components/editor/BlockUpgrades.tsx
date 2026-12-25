"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { blockUpgrades, upgradeInstruction, type Upgrade } from "../../lib/editor/blockUpgrades";
import { readIgnored, rememberIgnored } from "../../lib/editor/ignoredIssues";
import type { EditorSession } from "./useEditorSession";

/**
 * "Could be a block" (AGENT-PLAN §34 W10): up to three places where the prose would read better as one of the site's blocks. They do
 * not count against readiness. Trying one asks in the box under the text, where the block is a version until it is kept.
 */
export function BlockUpgrades({ session }: { session: EditorSession }) {
  const { editor, talks, aiModel, rendered } = session;
  const [dismissed, setDismissed] = useState(readIgnored);
  // `rendered` changes with the draft, which is when the offers can.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const offers = useMemo(() => (editor && aiModel ? blockUpgrades(editor.state.doc, dismissed) : []), [editor, aiModel, dismissed, rendered]);
  if (offers.length === 0) return null;

  const tryIt = (offer: Upgrade) => {
    // Looked up again, since the draft may have moved since the list was drawn.
    const now = editor && blockUpgrades(editor.state.doc, dismissed).find((one) => one.key === offer.key);
    if (now) talks.ask({ asked: now.title, instruction: upgradeInstruction(now.directive), keepsWords: true, countedAs: "Could be a block" }, { mode: "replace", from: now.from, to: now.to });
  };
  const never = (offer: Upgrade) => {
    const next = new Set([...dismissed, offer.key]);
    rememberIgnored(next);
    setDismissed(next);
  };

  return (
    <section className="ed-issue" style={{ "--c": "var(--vio)" } as CSSProperties} data-tile="block-upgrades">
      <div className="ed-issue-h">
        <i aria-hidden="true" />
        <b>Could be a block</b>
        {offers.length > 1 && <em>{offers.length}</em>}
      </div>
      {offers.map((offer) => (
        <div key={offer.key} className="ed-issue-p">
          <p>
            <b>{offer.title}</b> {offer.detail}
          </p>
          <div className="ed-issue-m" data-cloud="">
            <button type="button" onClick={() => tryIt(offer)}>
              ✦ Try it
            </button>
            <button type="button" onClick={() => never(offer)}>
              Never suggest this
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
