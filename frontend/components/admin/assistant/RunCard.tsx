"use client";

import type { RunView } from "../../../lib/agent/reducer";
import GoOn from "./GoOn";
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
 * and a row for each tool it called with how long that took. Where the conversation can go on (`goesOn`), each step offers a new version of
 * the answer from there. A run still going is drawn by RunLine.
 */
export default function RunCard({ view, number, goesOn = false }: { view: RunView; number: number; goesOn?: boolean }) {
  const status = STATUS[view.status];
  if (!status || (view.steps.length === 0 && !view.run)) return null;
  const usage = view.run?.usage;
  const run = goesOn ? view.runId : undefined;
  const cutShort = (view.status === "failed" || view.status === "stopped") && view.steps.length > 0;
  return (
    <div className="ag-rc">
      <div className="rh">
        <b>Run {number}</b>
        <span className={status.tone}>{status.word}</span>
        <span className="sp" />
        {usage && <span>{tokensText(usage.input_tokens, usage.output_tokens, usage.cache_read_tokens)}</span>}
        {run && cutShort && <GoOn run={run} from={{ from: "stop" }} label="Go on" tip="Takes up the answer where it stopped. The steps below are kept, not paid for again." />}
      </div>
      {view.steps.map((step) => (
        <div className={run ? "stp at" : "stp"} key={step.call.id}>
          <i className={step.state === "failed" ? "bad" : ""} aria-hidden="true">
            {step.state === "failed" ? "✕" : "✓"}
          </i>
          <span>{stepLabel(step.call)}</span>
          <small>{step.ms !== undefined ? took(step.ms) : ""}</small>
          {run &&
            (step.state === "failed" ? (
              <GoOn run={run} from={{ from: "again", call: step.call.id }} label="Retry this step" tip="Takes this step again and goes on from it, as a new version of the answer" />
            ) : (
              <GoOn run={run} from={{ from: "after", call: step.call.id }} label="Go on from here" tip="Keeps the steps up to this one and answers again from it, as a new version" />
            ))}
        </div>
      ))}
    </div>
  );
}
