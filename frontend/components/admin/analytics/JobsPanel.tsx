"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { useScrollToHash } from "../../../hooks/useScrollToHash";
import { failureReason } from "../../../lib/admin/client";
import { adminJobs, adminRunJob, jobsNeedingALook, nearTime, tookInWords, type JobRow } from "../../../lib/admin/jobs";
import { showToast } from "../../../lib/toast";
import LoadError from "../LoadError";

const COLUMNS = { "--cols": "minmax(0, 1.5fr) 118px 128px 84px 128px 96px" } as CSSProperties;
/** Often enough that "in 6 s" stays true for the quick jobs, and quicker while one is running. */
const REFRESH_MS = 10_000;
const REFRESH_RUNNING_MS = 1500;

/** Where a job's failures are listed one by one, for the job that has such a place. */
const FAILURES: Record<string, string> = { email: "/admin/settings/newsletter#failed-emails" };

/** Analytics → Server → Background jobs (docs/redesign `AdminTools`, section 8): what runs on its own, how it went, and Run now. */
export default function JobsPanel() {
  const [jobs, setJobs] = useState<JobRow[] | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      adminJobs().then((found) => {
        loaded();
        setJobs(found);
      }, failed),
    [failed, loaded],
  );
  const running = jobs?.some((job) => job.running) ?? false;
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, running ? REFRESH_RUNNING_MS : REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, running]);
  useScrollToHash("jobs", jobs !== null);

  const runNow = async (job: JobRow) => {
    setAsked(job.key);
    try {
      await adminRunJob(job.key);
    } catch (error) {
      showToast({ tone: "error", text: `“${job.title}” did not start`, detail: failureReason(error, "Try again.") });
    } finally {
      await load();
      setAsked(null);
    }
  };

  if (!jobs && !loadError) return null;
  const now = new Date();
  return (
    <section id="jobs" className="ly-pn ax-all">
      <h5 className="ly-pnh">
        <span>Background jobs</span>
        {jobs && <span className="ax-leg">{jobsNeedingALook(jobs)}</span>}
      </h5>
      {!jobs ? (
        <LoadError title="The background jobs could not be loaded" reason={loadError ?? ""} onRetry={() => void load()} />
      ) : (
        <div className="ad-list">
          <div className="ad-row wide h" style={COLUMNS}>
            <span>Job</span>
            <span>Runs</span>
            <span>Last run</span>
            <span>Took</span>
            <span>Next</span>
            <span />
          </div>
          {jobs.map((job) => {
            const failures = / failed$/.test(job.note) || job.error ? FAILURES[job.key] : undefined;
            return (
              <div key={job.key} className="ad-row wide" style={COLUMNS}>
                <span>
                  <b>{job.title}</b>
                  {job.error ? <small className="bad">{job.error}</small> : job.note && <small>{job.note}</small>}
                </span>
                <span className="n" data-label="Runs">{job.runs}</span>
                <span className="n" data-label="Last run">{job.running ? "running now" : job.last_at ? nearTime(job.last_at, now) : "not yet"}</span>
                <span className="n" data-label="Took">{job.took_ms !== null && !job.running ? tookInWords(job.took_ms) : ""}</span>
                <span className="n" data-label="Next">{job.next_at ? nearTime(job.next_at, now) : ""}</span>
                {(job.by_hand || failures) && (
                  <span className="r">
                    {failures ? (
                      <Link className="k-btn xs" href={failures}>
                        See failed
                      </Link>
                    ) : (
                      <button type="button" className="k-btn xs" disabled={job.running || asked === job.key} onClick={() => void runNow(job)} aria-label={`Run “${job.title}” now`}>
                        Run now
                      </button>
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
