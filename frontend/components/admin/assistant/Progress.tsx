"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useNow } from "../../../hooks/useNow";
import { usualRange } from "../../../lib/agent/estimate";
import { clockText, headWord, progressBar, progressNote, stalledFor, type ProgressStatus, type ProgressStep } from "../../../lib/agent/progress";
import { cents, took } from "../../../lib/agent/steps";
import FillBar from "../../ui/FillBar";
import Chevron from "./Chevron";

/** Finished steps beyond this many fold into one line, so a long run does not push the answer off the screen. */
const SHOWN_DONE = 5;

/**
 * A long piece of work as one card (AGENT-PLAN §53, boards 30 and "Alive, never stuck"): what it is doing in words, for how
 * long, what it has finished, why it waits, and what can be done about it. It draws whatever status it is given, so a chat run
 * and a background job look the same, and it keeps its own clock between updates.
 */
export default function Progress({
  status,
  label,
  onKeepWaiting,
  onRetry,
  onStop,
  onPause,
  onResume,
  actions,
  openAtFirst = false,
  stepAction,
  children,
}: {
  status: ProgressStatus;
  /** What this piece of work is called, ahead of its state: "Run 4". */
  label?: string;
  /** What may be done about a stall (board 22d); without them the card only reports it. */
  onKeepWaiting?: () => void;
  onRetry?: () => void;
  onStop?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  /** What only this kind of work can be told to do, in the same row as Pause and Stop. */
  actions?: ReactNode;
  /** The owner asked for the steps already, so work that is over begins with its list open. */
  openAtFirst?: boolean;
  /** What can be done from a step, by its id. */
  stepAction?: (step: string) => ReactNode;
  children?: ReactNode;
}) {
  const [toggled, setToggled] = useState<boolean | null>(openAtFirst || null);
  const live = status.state === "working" || status.state === "paused";
  // Never earlier than what the status already knows: the shared clock is 0 on the server and stale before its first tick.
  const now = Math.max(useNow(live), status.heardAt ?? status.startedAt);
  const stalled = stalledFor(status, now);
  const open = status.steps.length > 0 && (toggled ?? live);
  const word = headWord(status, now);
  const elapsed = Math.max(0, (status.endedAt ?? now) - status.startedAt);
  const time = live ? (status.state === "working" && elapsed >= 2000 ? clockText(elapsed) : "") : elapsed > 0 ? took(elapsed) : "";
  // After ten seconds a wait says how long this kind of run usually takes: a range from history, never a percentage.
  const usually = status.state === "working" && stalled === null && status.usual && elapsed >= 10_000 ? `usually ${usualRange(status.usual)}` : "";
  const bar = progressBar(status);
  const note = progressNote(status, now);
  const resumable = status.state === "paused" && status.wait?.why !== "owner" && onResume;
  const stuck = stalled !== null && (onKeepWaiting || onRetry);

  return (
    <div className={`ag-run${status.state === "done" ? "" : " unfinished"}${stalled !== null ? " stalled" : ""}${open ? " open" : ""}`} style={{ margin: 0 }}>
      <button type="button" className="rh" aria-expanded={open} disabled={status.steps.length === 0} onClick={() => setToggled(!open)}>
        <b>{label ? `${label} · ${word.toLowerCase()}` : word}</b>
        <span className="what">
          {stalled !== null ? `No progress for ${stalled} s` : status.doing}
          {stalled === null && status.count && <span className="count"> · {status.count}</span>}
        </span>
        <span className="sp" />
        {/* The counting parts change every second, which a screen reader must not be told. */}
        {(live || time) && (
          // One box, so a long head wraps the range under the clock and leaves the chevron where it is.
          <span className="clock">
            {time && <span className="time" aria-hidden={live}>{time}{usually && " ·"}</span>}
            {usually && <span className="usually" aria-hidden="true">{usually}</span>}
          </span>
        )}
        {!live && status.costMicros !== undefined && <span className="cost">{cents(status.costMicros)}</span>}
        {status.steps.length > 0 && <Chevron />}
      </button>
      {bar && <FillBar kind="edge" fraction={bar === "sliding" ? (stalled !== null ? 0 : null) : bar.done / bar.total} label={bar === "sliding" ? undefined : "Done so far"} color="var(--vio)" />}
      {note && <p className="hint">{note}</p>}
      {/* Said once per change of step: the counting clock and word count stay out of it. */}
      {live && (
        <span className="k-spoken" role="status">
          {word}: {stalled !== null ? "no progress" : status.doing}
        </span>
      )}
      {(stuck || resumable || (live && onPause) || actions) && (
        <div className="choices" role="group" aria-label={stuck ? "The run has gone quiet" : "Run controls"}>
          {stalled !== null && onKeepWaiting && <button type="button" className="k-btn xs" onClick={onKeepWaiting}>Keep waiting</button>}
          {stalled !== null && onRetry && <button type="button" className="k-btn xs" onClick={onRetry}>Retry this step</button>}
          {stalled !== null && status.steps.length > 0 && !open && (
            <button type="button" className="k-btn xs ghost" onClick={() => setToggled(true)}>See the trace</button>
          )}
          {resumable && <button type="button" className="k-btn xs" onClick={onResume}>Resume</button>}
          {actions}
          {status.state === "working" && onPause && <button type="button" className="k-btn xs ghost" onClick={onPause}>Pause</button>}
          {onStop && <button type="button" className="k-btn xs ghost" onClick={onStop}>Stop</button>}
        </div>
      )}
      {children}
      {open && <Steps steps={status.steps} action={stepAction} />}
    </div>
  );
}

const MARKS: Record<ProgressStep["state"], { mark: string; class: string; said: string }> = {
  queued: { mark: "", class: "next", said: "Not started" },
  running: { mark: "…", class: "run", said: "Working on" },
  waiting: { mark: "…", class: "wait", said: "Waiting" },
  done: { mark: "✓", class: "", said: "Done" },
  failed: { mark: "✕", class: "bad", said: "Failed" },
};

/** The steps of a run, or the parts of a job with their sections beneath. A part with every section done shows only its count. */
function Steps({ steps, action }: { steps: ProgressStep[]; action?: (step: string) => ReactNode }) {
  const finished = steps.filter((step) => step.state === "done");
  const folded = finished.length > SHOWN_DONE + 1 ? finished.slice(0, -SHOWN_DONE) : [];
  const [all, setAll] = useState(false);
  const shown = all ? steps : steps.filter((step) => !folded.includes(step));
  return (
    <div className="steps">
      {!all && folded.length > 0 && (
        <button type="button" className="st more" onClick={() => setAll(true)}>
          <i aria-hidden="true">✓</i>
          <span>{folded.length} earlier steps</span>
        </button>
      )}
      {shown.map((step) => {
        const sections = step.steps ?? [];
        const sectionsDone = sections.filter((section) => section.state === "done").length;
        const complete = sections.length > 0 && sectionsDone === sections.length;
        return (
          <div className="part" key={step.id}>
            <Row step={step} measure={sections.length > 0 ? `${sectionsDone} of ${sections.length}` : undefined} action={action?.(step.id)} />
            {!complete && !step.folded && sections.map((section) => <Row key={section.id} step={section} section />)}
          </div>
        );
      })}
    </div>
  );
}

function Row({ step, measure, section, action }: { step: ProgressStep; measure?: string; section?: boolean; action?: ReactNode }) {
  const { mark, class: tone, said } = MARKS[step.state];
  const counted = measure ?? (step.state === "running" && step.total ? `${step.done ?? 0} of ${step.total}` : step.ms !== undefined ? took(step.ms) : "");
  const row = (
    <div className={`st${section ? " sub" : ""}${step.state === "queued" ? " queued" : ""}${action ? " at-step" : ""}`}>
      <i className={tone} aria-hidden="true">{mark}</i>
      <span>
        <span className="k-spoken">{said}: </span>
        {step.href ? <Link href={step.href}>{step.label}</Link> : step.label}
        {step.note && <em className="note"> · {step.note}</em>}
      </span>
      <small>{counted}</small>
      {action}
    </div>
  );
  if (!step.live) return row;
  return (
    <>
      {row}
      <div className="said-now">{step.live}</div>
    </>
  );
}

/**
 * A one-shot AI action at work: what it was asked for and how long it has been. These answer in one piece, so there are no
 * steps to show; counting is what tells a slow model from a frozen screen.
 */
export function Working({ label }: { label: string }) {
  const [start] = useState(() => Date.now());
  const elapsed = Math.max(0, useNow(true) - start);
  return (
    <p className="ag-think">
      <span role="status">{label}</span>
      {elapsed >= 2000 && <span className="time" aria-hidden="true">{clockText(elapsed)}</span>}
      {elapsed >= 15_000 && <span className="why">{elapsed >= 60_000 ? "A long draft can take a few minutes." : "Waiting for the model."}</span>}
    </p>
  );
}
