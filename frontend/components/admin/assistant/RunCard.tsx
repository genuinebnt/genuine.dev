"use client";

import type { RunView } from "../../../lib/agent/reducer";
import { stepLabel, took, tokensText } from "../../../lib/agent/steps";

const STATUS: Record<RunView["status"], { word: string; tone: "ok" | "bad" | "" }> = {
  idle: { word: "waiting", tone: "" },
  streaming: { word: "working", tone: "" },
  done: { word: "done", tone: "ok" },
  stopped: { word: "stopped", tone: "" },
  failed: { word: "failed", tone: "bad" },
  paused: { word: "paused", tone: "" },
};

/**
 * What one run did, step by step (docs/redesign board 16): its number in the conversation, how it stands, what it used, and a row
 * for each tool it called with how long that took. A run that read nothing and has not finished shows no card.
 */
export default function RunCard({ view, number, onStop }: { view: RunView; number: number; onStop: () => void }) {
  if (view.steps.length === 0 && view.status !== "streaming" && !view.run) return null;
  const status = view.held && view.status === "streaming" ? { word: "paused", tone: "" as const } : STATUS[view.status];
  const usage = view.run?.usage;
  return (
    <div className="ag-rc">
      <div className="rh">
        <b>Run {number}</b>
        <span className={status.tone}>{status.word}</span>
        <span className="sp" />
        {usage ? <span>{tokensText(usage.input_tokens, usage.output_tokens, usage.cache_read_tokens)}</span> : view.status === "streaming" && <button type="button" onClick={onStop}>Stop</button>}
      </div>
      {view.steps.map((step) => (
        <div className="stp" key={step.call.id}>
          <i className={step.state === "running" ? "run" : step.state === "failed" ? "bad" : ""} aria-hidden="true">
            {step.state === "running" ? "…" : step.state === "failed" ? "✕" : "✓"}
          </i>
          <span>
            {stepLabel(step.call)}
            {step.state === "running" && step.note ? ` · ${step.note}` : ""}
          </span>
          <small>{step.ms !== undefined ? took(step.ms) : step.done !== undefined && step.total !== undefined ? `${step.done}/${step.total}` : ""}</small>
        </div>
      ))}
    </div>
  );
}
