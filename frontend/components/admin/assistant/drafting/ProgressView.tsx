"use client";

import Link from "next/link";
import { useState } from "react";
import { useNow } from "../../../../hooks/useNow";
import { formatTime } from "../../../../lib/dates";
import { liveTail, marksOf, minutesLeft, moveJob, plural, sectionsOf, type Job, type Part } from "../../../../lib/drafting";
import { clock } from "./clock";

function Dot({ state }: { state: "done" | "now" | "wait" | "bad" }) {
  const label = { done: "Written", now: "Being written", wait: "Not written yet", bad: "Could not be written" }[state];
  return (
    <span className={`dot ${state}`} role="img" aria-label={label}>
      {state === "done" ? "✓" : state === "bad" ? "!" : ""}
    </span>
  );
}

function stateOf(part: Part, writing: boolean): "done" | "now" | "wait" | "bad" {
  if (part.sections.every((section) => section.state === "done")) return "done";
  if (writing && part.sections.some((section) => section.state === "writing")) return "now";
  return part.sections.some((section) => section.state === "failed") ? "bad" : "wait";
}

/** A job being written, or waiting: every part, the sections of the one in hand and the words as they come. */
export default function ProgressView({ job, onJob }: { job: Job; onJob: (job: Job) => void }) {
  const writing = job.state === "writing";
  const now = useNow(writing);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const all = sectionsOf(job);
  const done = all.filter((section) => section.state === "done").length;
  const marks = job.parts.reduce((sum, part) => sum + marksOf(part), 0);
  const failed = all.filter((section) => section.state === "failed").length;
  // The part in hand: the one being written, else the first with anything left.
  const current = job.parts.findIndex((part) => part.sections.some((section) => section.state === "writing"));
  const inHand = current >= 0 ? current : job.parts.findIndex((part) => part.sections.some((section) => section.state !== "done"));
  const left = writing ? minutesLeft(job, now) : null;
  const goOn = job.stop_after !== null && job.parts.slice(0, job.stop_after).every((part) => part.sections.every((section) => section.state !== "waiting"));

  const move = async (to: "pause" | "resume" | "stop" | "retry") => {
    setBusy(true);
    setProblem(null);
    try {
      onJob(await moveJob(job.id, to));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That didn't work.");
    }
    setBusy(false);
  };

  const heading = writing ? `Writing ${job.title}` : job.state === "paused" ? `Paused · ${job.title}` : `Stopped · ${job.title}`;
  return (
    <div className="dj" role="group" aria-label={heading}>
      <div className="row">
        <h5>{heading}</h5>
        <span className="sp" />
        {writing && (
          <>
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => void move("pause")}>
              Pause
            </button>
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => void move("stop")}>
              Stop
            </button>
          </>
        )}
      </div>
      {job.state === "paused" && job.pause_reason && (
        <p className="note">
          {job.pause_reason}
          {job.resume_at && (
            <>
              {" "}
              It goes on by itself at <b>{formatTime(job.resume_at, { local: true })}</b>.
            </>
          )}{" "}
          Everything written so far is saved.
        </p>
      )}
      <div className="row sub">
        <span>
          {done} of {plural(all.length, "section")} done
        </span>
        <span className="sp" />
        {writing && job.started_at && (
          <span>
            {Math.floor((now - Date.parse(job.started_at)) / 60_000)} min so far{left !== null && ` · about ${left} left`}
          </span>
        )}
      </div>
      <div className="bar" role="progressbar" aria-label="Sections written" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={done}>
        <i style={{ inlineSize: `${(100 * done) / Math.max(1, all.length)}%` }} />
      </div>
      {job.parts.map((part, index) => {
        const state = stateOf(part, writing);
        const written = part.sections.filter((section) => section.state === "done").length;
        return (
          <div key={part.title} className="pb">
            <div className="st">
              <Dot state={state} />
              <b className={written > 0 || state === "now" ? "" : "idle"}>
                {index + 1} · {part.title}
              </b>
              <small>
                {written > 0 && part.slug ? <Link href={`/admin/edit/${part.slug}`}>Open draft</Link> : null}
                {state !== "done" && written > 0 && ` ${written} of ${part.sections.length}`}
              </small>
            </div>
            {index === inHand && (
              <div className="secs">
                {part.sections.map((section, position) => {
                  const active = writing && section.state === "writing";
                  const live = active && job.live?.part === index && job.live.position === position ? job.live : null;
                  return (
                    <div key={section.title}>
                      <div className="st">
                        <Dot state={section.state === "done" ? "done" : section.state === "failed" ? "bad" : active ? "now" : "wait"} />
                        <span className={active ? "strong" : ""}>{section.title}</span>
                        <small>{live ? `writing · ${clock(now - Date.parse(live.since))}` : (section.note ?? "")}</small>
                      </div>
                      {live && live.text && <p className="live">{liveTail(live.text)}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {(marks > 0 || failed > 0) && (
        <div className="part sub">
          {marks > 0 && <span className="flag">{marks} to check</span>}
          {failed > 0 && <span className="flag">{plural(failed, "section")} could not be written</span>}
        </div>
      )}
      {problem && <p className="ag-cnt no" role="alert">{problem}</p>}
      {!writing && (
        <div className="row">
          <button type="button" className="k-btn go" disabled={busy} onClick={() => void move("resume")}>
            {goOn ? "Write the rest" : job.state === "stopped" ? "Go on writing" : "Resume now"}
          </button>
          {failed > 0 && (
            <button type="button" className="k-btn" disabled={busy} onClick={() => void move("retry")}>
              Try those again
            </button>
          )}
          {job.state === "paused" && job.resume_at && (
            <Link className="k-btn" href="/admin/settings/ai">
              Use another model
            </Link>
          )}
          {job.state === "paused" && (
            <button type="button" className="k-btn" disabled={busy} onClick={() => void move("stop")}>
              Stop here
            </button>
          )}
        </div>
      )}
    </div>
  );
}
