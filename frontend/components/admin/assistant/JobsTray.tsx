"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { cancelRun, pauseRun, resumeRun } from "../../../lib/agent/client";
import { openAssistant } from "../../../lib/agent/dock";
import { headline, progressText, share, type Jobs, type NeedsYouJob, type RecentJob, type RunningJob } from "../../../lib/agent/jobs";
import { refreshJobs } from "../../../lib/agent/jobsStore";
import { describeCall } from "../../../lib/agent/memory";
import { ago } from "../../../lib/agent/time";
import ErrorNote from "../../ui/ErrorNote";
import { closeAllLayers } from "../../../lib/layerHistory";
import FillBar from "../../ui/FillBar";
import HandoffCard from "./HandoffCard";
import { onOutsidePress } from "../../../lib/outsidePress";
import { RowsWaiting } from "@/components/ui/Skeleton";

const ENDINGS: Record<RecentJob["ending"], { word: string; color: string }> = {
  finished: { word: "done", color: "var(--grn)" },
  failed: { word: "failed", color: "var(--bad)" },
  stopped: { word: "stopped", color: "var(--dim)" },
  interrupted: { word: "interrupted", color: "var(--warn)" },
};

function Running({ job }: { job: RunningJob }) {
  const done = share(job);
  const [handoff, setHandoff] = useState(false);
  return (
    <div className="ag-job" style={{ "--c": job.paused || job.out_of_budget ? "var(--warn)" : "var(--fnc)" } as CSSProperties}>
      <div className="t">
        <span className="ag-dot" />
        {job.title}
        <small>{progressText(job)}</small>
      </div>
      <FillBar fraction={done} label={job.title} color="var(--c)" />
      {job.out_of_budget ? <div className="s">This month&apos;s AI spend reached the cap in Settings → AI.</div> : job.note && <div className="s">{job.note}</div>}
      <div className="a k-ai-acts">
        {!job.out_of_budget && (
          <button
            type="button"
            onClick={() => {
              void (job.paused ? resumeRun(job.run) : pauseRun(job.run)).catch(() => undefined).finally(refreshJobs);
            }}
          >
            {job.paused ? "Resume" : "Pause"}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            void cancelRun(job.run).catch(() => undefined).finally(refreshJobs);
          }}
        >
          Stop
        </button>
        {job.thread && (
          <button type="button" aria-expanded={handoff} onClick={() => setHandoff(!handoff)}>
            Hand off
          </button>
        )}
      </div>
      {handoff && <HandoffCard job={job} />}
    </div>
  );
}

function Waiting({ job, onReview }: { job: NeedsYouJob; onReview: () => void }) {
  const said = describeCall({ id: job.call, tool: job.tool, args: job.args });
  return (
    <div className="ag-job">
      <div className="t">
        <span className="ag-dot" />
        {said.title}
        <small>needs you</small>
      </div>
      {said.detail && <div className="s">{said.detail.split("\n")[0]}</div>}
      <div className="a k-ai-acts">
        <button className="go" type="button" onClick={onReview}>
          Review
        </button>
      </div>
    </div>
  );
}

function Recent({ job }: { job: RecentJob }) {
  const ending = ENDINGS[job.ending];
  return (
    <div className="ag-job" style={{ "--c": ending.color } as CSSProperties}>
      <div className="t">
        <span className="ag-dot" />
        {job.title}
        <small>
          {ending.word} · {ago(job.ended_at)}
        </small>
      </div>
      {job.summary && <div className="s">{job.summary}</div>}
    </div>
  );
}

/** What is running with its progress, what waits for you with a Review button, and what finished lately. */
export function JobsList({ jobs, failed, loaded, onClose }: { jobs: Jobs; failed: boolean; loaded: boolean; onClose: () => void }) {
  const router = useRouter();
  const empty = jobs.running.length + jobs.needs_you.length + jobs.recent.length === 0;
  return (
    <>
      {jobs.running.map((job) => (
        <Running key={job.run} job={job} />
      ))}
      {jobs.needs_you.map((job) => (
        <Waiting
          key={job.call}
          job={job}
          onReview={() => {
            // A stored proposal has no conversation to open; the inbox is where it is answered.
            if (job.proposal) void closeAllLayers().then(() => router.push("/admin/assistant/inbox"));
            else openAssistant({ thread: job.thread ?? undefined });
            onClose();
          }}
        />
      ))}
      {jobs.recent.map((job) => (
        <Recent key={job.run} job={job} />
      ))}
      {empty && !failed && !loaded && <RowsWaiting of="the assistant’s jobs" count={2} height={44} />}
      {empty && (failed || loaded) && (
        <p className="none" role="status">
          {failed ? <ErrorNote>The assistant&apos;s jobs couldn&apos;t be loaded. They will be asked for again in a moment.</ErrorNote> : "Nothing is running. Long jobs you ask the assistant for show here with their progress."}
        </p>
      )}
    </>
  );
}

/**
 * The assistant's jobs under the header (docs/redesign board 16). Closing is the owner's: Esc, a click elsewhere, or the button that
 * opened it. A phone has them in a sheet instead (`AssistantButtons`).
 */
export default function JobsTray({ anchor, onClose, ...list }: { jobs: Jobs; failed: boolean; loaded: boolean; onClose: () => void; anchor: React.RefObject<HTMLElement | null> }) {
  useEffect(() => {
    // Captured and stopped, so Esc puts the tray away and leaves the panel under it open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    const stop = onOutsidePress((target) => Boolean(anchor.current?.contains(target) || target.closest("[data-tray-toggle]")), onClose);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      stop();
    };
  }, [onClose, anchor]);

  return (
    <div ref={leaveMotion} className="ag-tray" role="dialog" aria-label="Assistant jobs" data-tile="jobs-tray">
      <div className="h">
        Assistant jobs
        <span>{headline(list.jobs)}</span>
      </div>
      <JobsList {...list} onClose={onClose} />
    </div>
  );
}
