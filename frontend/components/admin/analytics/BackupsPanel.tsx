"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoadError } from "../../../hooks/useLoadError";
import { useScrollToHash } from "../../../hooks/useScrollToHash";
import { formatBytes } from "../../../lib/admin/analytics";
import { dumpDetail, summariseBackups } from "../../../lib/admin/backups";
import { adminBackups, type BackupRun } from "../../../lib/admin/client";
import { timeAgo } from "../../../lib/admin/notifications";
import EmptyState from "../../ui/EmptyState";
import LoadError from "../LoadError";

const SHOWN = 5;

/** Analytics → Server → Database backups (docs/redesign `AdminTools`, section 8): the newest nightly dumps and whether each one restores. */
export default function BackupsPanel() {
  const [runs, setRuns] = useState<BackupRun[] | null>(null);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(() => {
    adminBackups().then(
      (found) => {
        loaded();
        setRuns(found);
      },
      failed,
    );
  }, [failed, loaded]);
  useEffect(load, [load]);
  useScrollToHash("backups", runs !== null);

  if (!runs && !loadError) return null;
  const now = new Date();
  return (
    <section id="backups" className="ly-pn ax-all">
      <h5 className="ly-pnh">
        <span>Database backups</span>
      </h5>
      {!runs ? (
        <LoadError title="The backup record could not be loaded" reason={loadError ?? ""} onRetry={load} />
      ) : runs.length === 0 ? (
        <EmptyState title="No backup reported" text="The server reports here once OPS_TOKEN is set in its .env file and the nightly job from docs/DEPLOY.md is on. Copies made before then are not listed." />
      ) : (
        <>
          <div className="ox-list">
            {runs.slice(0, SHOWN).map((run) => {
              const bad = !run.ok || run.restore_ok === false;
              return (
                <div key={run.id} className="ox-row">
                  <span>
                    <em className={`ax-st ${bad ? "exited" : "running"}`}>{bad ? "Failed" : "OK"}</em>
                  </span>
                  <span>
                    <b>{run.kind} dump</b>
                    <small>{dumpDetail(run)}</small>
                  </span>
                  <span className="ox-n">{run.ok ? formatBytes(run.bytes) : ""}</span>
                  <span className="ox-ago">{timeAgo(run.finished_at, now)}</span>
                </div>
              );
            })}
          </div>
          <p className="ox-cap">{summariseBackups(runs, now).text}</p>
        </>
      )}
    </section>
  );
}
