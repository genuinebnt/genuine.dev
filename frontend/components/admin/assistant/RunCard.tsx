"use client";

import type { RunView } from "../../../lib/agent/reducer";
import { stepLabel, took, tokensText } from "../../../lib/agent/steps";

/** A message that never started has no card, so its states are not here. */
const STATUS: Partial<Record<RunView["status"], { word: string; tone: "ok" | "bad" | "" }>> = {
  idle: { word: "waiting", tone: "" },
  streaming: { word: "working", tone: "" },
  done: { word: "done", tone: "ok" },
  stopped: { word: "stopped", tone: "" },
  failed: { word: "failed", tone: "bad" },
  paused: { word: "paused", tone: "" },
};

/**
 * What one finished run did, step by step (docs/redesign board 16): its number in the conversation, how it ended, what it used,
 * and a row for each tool it called with how long that took. A run still going is drawn by RunLine.
 */
export default function RunCard({ view, number }: { view: RunView; number: number }) {
  const status = STATUS[view.status];
  if (!status || (view.steps.length === 0 && !view.run)) return null;
  const usage = view.run?.usage;
  return (
    <div className="ag-rc">
      <div className="rh">
        <b>Run {number}</b>
        <span className={status.tone}>{status.word}</span>
        <span className="sp" />
        {usage && <span>{tokensText(usage.input_tokens, usage.output_tokens, usage.cache_read_tokens)}</span>}
      </div>
      {view.steps.map((step) => (
        <div className="stp" key={step.call.id}>
          <i className={step.state === "failed" ? "bad" : ""} aria-hidden="true">
            {step.state === "failed" ? "✕" : "✓"}
          </i>
          <span>{stepLabel(step.call)}</span>
          <small>{step.ms !== undefined ? took(step.ms) : ""}</small>
        </div>
      ))}
    </div>
  );
}
