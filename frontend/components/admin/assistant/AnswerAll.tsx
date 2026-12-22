"use client";

import { useState } from "react";
import { acceptableTogether } from "../../../lib/agent/memory";
import { useReworded } from "../../../lib/agent/reworded";
import type { ToolCall } from "../../../lib/agent/wire";
import { useDiagramGate } from "./useDiagramGate";

/**
 * One press for several waiting changes, in the order they were asked; it stops at the first answer that does not arrive.
 * What goes live, leaves the site or deletes something is left for its own button, and so is a change whose diagram cannot be
 * read; the row says so. A change the owner has reworded goes with the owner's words, which `onAnswer` is given.
 */
export default function AnswerAll<T extends ToolCall>({ calls, onAnswer }: { calls: T[]; onAnswer: (call: T, approve: boolean, words?: string) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const together = acceptableTogether(calls);
  const alone = calls.length - together.length;
  const reworded = useReworded();
  const asked = together.map((call) => ({ call, as: reworded(call) }));
  const gate = useDiagramGate(asked.map((item) => item.as.call));
  const checked = asked.map((item) => ({ ...item, ...gate(item.as.call) }));
  const ready = checked.filter((item) => !item.blocked && !item.as.empty).map((item) => ({ call: item.call, words: item.as.words }));
  const unreadable = checked.filter((item) => item.finding).length;
  const reading = checked.some((item) => item.blocked && !item.finding);
  if (together.length < 2) return null;

  const answer = async (some: { call: T; words?: string }[], approve: boolean) => {
    setBusy(true);
    for (const { call, words } of some) if (!(await onAnswer(call, approve, words))) break;
    setBusy(false);
  };
  return (
    <div className="ag-all" role="group" aria-label="Answer every change at once">
      <div className="k-ai-acts">
        <button className="go" type="button" disabled={busy || reading || ready.length === 0} onClick={() => void answer(ready, true)}>
          Accept all {reading ? together.length : ready.length}
        </button>
        <button type="button" disabled={busy} onClick={() => void answer(asked.map(({ call }) => ({ call })), false)}>
          Reject all {together.length}
        </button>
      </div>
      {unreadable > 0 && (
        <small>
          {unreadable} left out: {unreadable === 1 ? "its diagram" : "their diagrams"} cannot be read.
        </small>
      )}
      {alone > 0 && (
        <small>
          {alone} more {alone === 1 ? "publishes, sends or deletes, so it has its" : "publish, send or delete, so each has its"} own button.
        </small>
      )}
    </div>
  );
}
