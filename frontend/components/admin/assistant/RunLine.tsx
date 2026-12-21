"use client";

import { useState } from "react";
import { useNow } from "../../../hooks/useNow";
import { useSilence } from "../../../hooks/useSilence";
import type { RunView } from "../../../lib/agent/reducer";
import { stepLabel, took } from "../../../lib/agent/steps";

function cents(micros: number): string {
  const value = micros / 10_000;
  return value < 0.1 && micros > 0 ? "<0.1 ¢" : `${value.toFixed(value < 10 ? 1 : 0)} ¢`;
}

/** What the run is doing right now, in words: its running step, else that it is writing, else that it is thinking. */
export function nowDoing(view: RunView): string {
  const running = view.steps.findLast((step) => step.state === "running");
  if (running) return stepLabel(running.call);
  return view.text ? "Writing the answer" : "Thinking";
}

/**
 * One line above an answer (board 30): how many steps it took, what they were, how long and what it cost. While the run goes it says
 * what it is doing and counts the seconds, so a wait is never silent (AGENT-PLAN §53); the line opens to list every step.
 */
export default function RunLine({ view, askedAt }: { view: RunView; askedAt: number }) {
  const [open, setOpen] = useState(false);
  const streaming = view.status === "streaming";
  const now = useNow(streaming);
  const silent = useSilence(view);
  const stalled = silent !== null;
  if (!streaming && view.steps.length === 0 && !view.run) return null;

  const steps = view.run?.steps ?? view.steps.length;
  const spent = view.steps.reduce((sum, step) => sum + (step.ms ?? 0), 0);
  const elapsed = streaming ? took(Math.max(0, now - askedAt)) : spent > 0 ? took(spent) : "";
  const summary = view.steps.slice(0, 2).map((step) => stepLabel(step.call)).join(" · ");

  return (
    <div className={`ag-run${streaming ? " live" : ""}${stalled ? " stalled" : ""}${open ? " open" : ""}`} style={{ margin: 0 }}>
      <button type="button" className="rh" aria-expanded={open} disabled={view.steps.length === 0} onClick={() => setOpen(!open)}>
        <b>{stalled ? "Stalled" : streaming ? "Working" : `${steps} ${steps === 1 ? "step" : "steps"}`}</b>
        <span className="what">{stalled ? `No progress for ${silent} s` : streaming ? nowDoing(view) : summary}</span>
        <span className="sp" />
        {elapsed && <span>{elapsed}</span>}
        {!streaming && view.run && <span>{cents(view.run.usage.cost_micros)}</span>}
        {view.steps.length > 0 && (
          <svg className="chev" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 3.5 5 6.5 8 3.5" />
          </svg>
        )}
      </button>
      {streaming && <span className="bar" aria-hidden="true" />}
      {open && (
        <div className="steps">
          {view.steps.map((step) => (
            <div className="st" key={step.call.id}>
              <i className={step.state === "running" ? "run" : step.state === "failed" ? "bad" : ""} aria-hidden="true">
                {step.state === "running" ? "…" : step.state === "failed" ? "✕" : "✓"}
              </i>
              <span>{stepLabel(step.call)}</span>
              <small>{step.ms !== undefined ? took(step.ms) : ""}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
