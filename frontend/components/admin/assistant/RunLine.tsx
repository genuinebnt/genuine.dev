"use client";

import { useState } from "react";
import { useNow } from "../../../hooks/useNow";
import { useSilence } from "../../../hooks/useSilence";
import type { RunView } from "../../../lib/agent/reducer";
import { usualRange } from "../../../lib/agent/estimate";
import { stepLabel, took } from "../../../lib/agent/steps";

function cents(micros: number): string {
  const value = micros / 10_000;
  return value < 0.1 && micros > 0 ? "<0.1 ¢" : `${value.toFixed(value < 10 ? 1 : 0)} ¢`;
}

/** What the run is doing right now, in words: its running step, else what it waits for, else that it is writing or thinking. */
export function nowDoing(view: RunView): string {
  const running = view.steps.findLast((step) => step.state === "running");
  if (running) return stepLabel(running.call);
  if (view.checking) return view.checking;
  if (view.pending.some((item) => item.kind === "owner")) return "Waiting for your yes";
  return view.text ? "Writing the answer" : "Thinking";
}

/**
 * One line above an answer (board 30): how many steps it took, what they were, how long and what it cost. While the run goes it says
 * what it is doing and counts the seconds, so a wait is never silent (AGENT-PLAN §53); the line opens to list every step.
 */
export default function RunLine({
  view,
  askedAt,
  onKeepWaiting,
  onRetry,
  onStop,
}: {
  view: RunView;
  askedAt: number;
  /** What the owner may do about a stalled run (board 22d); without them the line only reports it. */
  onKeepWaiting?: () => void;
  onRetry?: () => void;
  onStop?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const streaming = view.status === "streaming";
  const now = useNow(streaming);
  const silent = useSilence(view);
  const stalled = silent !== null;
  if (!streaming && view.steps.length === 0 && !view.run) return null;

  const steps = view.run?.steps ?? view.steps.length;
  const spent = view.steps.reduce((sum, step) => sum + (step.ms ?? 0), 0);
  const elapsed = streaming ? took(Math.max(0, now - askedAt)) : spent > 0 ? took(spent) : "";
  // After ten seconds a wait says how long this agent's longer runs usually take: a range from its own history, never a percentage.
  const usually = streaming && !stalled && view.estimate && now - askedAt >= 10_000 ? `usually ${usualRange(view.estimate)}` : "";
  const summary = view.steps.slice(0, 2).map((step) => stepLabel(step.call)).join(" · ");

  return (
    <div className={`ag-run${streaming ? " live" : ""}${stalled ? " stalled" : ""}${open ? " open" : ""}`} style={{ margin: 0 }}>
      <button type="button" className="rh" aria-expanded={open} disabled={view.steps.length === 0} onClick={() => setOpen(!open)}>
        <b>{stalled ? "Stalled" : streaming ? "Working" : `${steps} ${steps === 1 ? "step" : "steps"}`}</b>
        <span className="what">{stalled ? `No progress for ${silent} s` : streaming ? nowDoing(view) : summary}</span>
        <span className="sp" />
        {usually && <span className="usually">{usually}</span>}
        {elapsed && <span>{elapsed}</span>}
        {!streaming && view.run && <span>{cents(view.run.usage.cost_micros)}</span>}
        {view.steps.length > 0 && (
          <svg className="chev" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 3.5 5 6.5 8 3.5" />
          </svg>
        )}
      </button>
      {streaming && <span className="bar" aria-hidden="true" />}
      {stalled && onKeepWaiting && onRetry && onStop && (
        <div className="choices" role="group" aria-label="The run has gone quiet">
          <button type="button" className="k-btn xs" onClick={onKeepWaiting}>Keep waiting</button>
          <button type="button" className="k-btn xs" onClick={onRetry}>Retry this step</button>
          {view.steps.length > 0 && !open && (
            <button type="button" className="k-btn xs ghost" onClick={() => setOpen(true)}>See the trace</button>
          )}
          <button type="button" className="k-btn xs ghost" onClick={onStop}>Stop</button>
        </div>
      )}
      {view.steered && view.steered.length > 0 && (
        <div className="said" aria-label="What you added to this run">
          {view.steered.map((text, index) => (
            <span key={index}>You added: “{text}”</span>
          ))}
        </div>
      )}
      {open && (
        <div className="steps">
          {view.steps.map((step) => (
            <div className="st" key={step.call.id}>
              <i className={step.state === "running" ? "run" : step.state === "failed" ? "bad" : ""} aria-hidden="true">
                {step.state === "running" ? "…" : step.state === "failed" ? "✕" : "✓"}
              </i>
              <span>
                {stepLabel(step.call)}
                {step.note && <em className="note"> · {step.note}{step.total ? ` (${step.done ?? 0} of ${step.total})` : ""}</em>}
              </span>
              <small>{step.ms !== undefined ? took(step.ms) : ""}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
