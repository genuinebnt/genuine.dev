"use client";

import Link from "next/link";
import { useState } from "react";
import { useNow } from "../../../../hooks/useNow";
import { awaitsTheRest, draftingStatus, marksOf, moveJob, sectionsOf, type Job } from "../../../../lib/drafting";
import Progress from "../Progress";
import { failureWords } from "../../../../lib/failureWords";
import { plural } from "../../../../lib/plural";
import ErrorNote from "../../../ui/ErrorNote";

/** A job being written, or waiting, on the assistant's progress card, with what only a job can be told to do. */
export default function ProgressView({ job, onJob }: { job: Job; onJob: (job: Job) => void }) {
  const writing = job.state === "writing";
  const now = useNow(writing);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const marks = job.parts.reduce((sum, part) => sum + marksOf(part), 0);
  const failed = sectionsOf(job).filter((section) => section.state === "failed").length;
  const rest = awaitsTheRest(job);
  // The card's own Resume is for a pause; a job that stopped, or finished the parts it was asked for, says what more it would do.
  const goOn = job.state === "stopped" ? "Go on writing" : !writing && rest ? "Write the rest" : null;
  const retryable = !writing && failed > 0;
  const otherModel = job.state === "paused" && Boolean(job.resume_at);

  const move = async (to: "pause" | "resume" | "stop" | "retry") => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      onJob(await moveJob(job.id, to));
    } catch (error) {
      setProblem(failureWords(error, "That didn't work."));
    }
    setBusy(false);
  };

  return (
    <Progress
      // The clock starts at 0 on the server and before its first tick, which would read as a time long past.
      status={draftingStatus(job, now || Date.parse(job.started_at ?? "") || 0)}
      onPause={writing ? () => void move("pause") : undefined}
      onResume={goOn ? undefined : () => void move("resume")}
      onStop={job.state === "stopped" ? undefined : () => void move("stop")}
      actions={
        goOn || retryable || otherModel ? (
          <>
            {goOn && (
              <button type="button" className="k-btn xs go" disabled={busy} onClick={() => void move("resume")}>
                {goOn}
              </button>
            )}
            {retryable && (
              <button type="button" className="k-btn xs" disabled={busy} onClick={() => void move("retry")}>
                Try those again
              </button>
            )}
            {otherModel && (
              <Link className="k-btn xs" href="/admin/settings/ai?tab=models">
                Use another model
              </Link>
            )}
          </>
        ) : undefined
      }
    >
      {(marks > 0 || failed > 0) && (
        <p className="said look">
          {marks > 0 && <span>{marks} to check</span>}
          {failed > 0 && <span>{plural(failed, "section")} could not be written</span>}
        </p>
      )}
      {problem && (
        <ErrorNote>
          {problem}
        </ErrorNote>
      )}
    </Progress>
  );
}
