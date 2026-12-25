"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { failureReason } from "../../../lib/admin/client";
import EmptyState from "../../ui/EmptyState";
import SettingField from "./SettingField";
import {
  SOURCE_LABELS,
  alertTone,
  drillOutcome,
  getRestoreDrills,
  hasOpenDrill,
  newestFinished,
  startRestoreDrill,
  type DrillOverview,
  type DrillRun,
  type DrillSource,
} from "../../../lib/admin/restoreDrills";
import { relativeTime } from "../../../lib/library";
import { formatDateTime } from "../../../lib/dates";
import ErrorNote from "../../ui/ErrorNote";
import StepMark from "../../ui/StepMark";

const POLL_MS = 3000;
const GREEN = { "--c": "var(--grn)" } as CSSProperties;
const BAD = { "--c": "var(--bad)" } as CSSProperties;
const SOURCES: DrillSource[] = ["content", "dump"];

const shortDate = (iso: string) => formatDateTime(iso, { local: true });

/** The drills and their verdict; polls while one is queued or running. */
export function useRestoreDrills() {
  const [overview, setOverview] = useState<DrillOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setOverview(await getRestoreDrills());
    } catch (err) {
      setError(failureReason(err, "The restore drills couldn't be loaded. Reload the page to try again."));
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const open = overview ? hasOpenDrill(overview.drills) : false;
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [open, refresh]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      setOverview(await startRestoreDrill());
    } catch (err) {
      setError(failureReason(err, "The drill didn't start. Try again."));
    } finally {
      setStarting(false);
    }
  }

  return { overview, error, starting, start };
}

/**
 * Settings → Backup → Restore drill (docs/redesign `Backup`): restores the newest backups into a
 * throwaway database each month and shows what that proved, or exactly what it did not.
 */
export function RestoreDrillPanel({
  overview,
  error,
  starting,
  imagesCopied,
  onStart,
}: {
  overview: DrillOverview | null;
  error: string | null;
  starting: boolean;
  /** Whether the GitHub backup holds the image files too. */
  imagesCopied: boolean;
  onStart: () => void;
}) {
  const now = new Date();
  const drills = overview?.drills ?? [];
  const status = overview?.status;
  const open = hasOpenDrill(drills);
  const tone = status ? alertTone(status.alert) : "none";
  const shown = newestFinished(drills, "content") ?? newestFinished(drills, "dump");

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Restore drill</span>
        {status && tone !== "none" && (
          <span className={tone === "ok" ? "k-pill c k-st-pub" : "k-pill c"} style={tone === "ok" ? GREEN : BAD}>
            {tone === "ok" && status.last_passed_at ? `passed · ${relativeTime(status.last_passed_at, now)}` : "needs attention"}
          </span>
        )}
      </h5>
      {error && <ErrorNote>{error}</ErrorNote>}
      <SettingField
        id="drill-run"
        label="Run a drill"
        help="Once a month the newest backups are restored into a throwaway database and checked against the live one. Nothing live is touched."
      >
        <button className="set-btn p" type="button" disabled={starting || open} onClick={onStart}>
          {starting ? "Starting…" : open ? "Drill running…" : "Run a drill now"}
        </button>
      </SettingField>
      {status && tone !== "ok" && (
        <p className={tone === "none" ? "k-help" : "k-help err"} role={tone === "none" ? undefined : "alert"}>{status.reason}</p>
      )}
      <div className="ly-kv" style={{ fontSize: 12.5 }}>
        {SOURCES.map((source) => (
          <SourceRow key={source} source={source} drills={drills} now={now} />
        ))}
        <div><span>Newest good dump</span><b>{status?.newest_good_dump ? relativeTime(status.newest_good_dump, now) : "none yet"}</b></div>
        <div><span>Newest content backup</span><b>{status?.newest_good_content_backup ? relativeTime(status.newest_good_content_backup, now) : "none yet"}</b></div>
      </div>
      {shown && shown.diff.length > 0 && (
        <div>
          <div className="set-diff head"><span>Rows</span><b>Live</b><b>Restored</b></div>
          {shown.diff.map((line) => (
            <div key={line.label} className="set-diff">
              <span>{line.label}</span>
              <b>{line.live}</b>
              <b style={line.restored < line.live ? { color: "var(--bad)" } : undefined}>{line.restored}</b>
            </div>
          ))}
        </div>
      )}
      {SOURCES.map((source) => {
        const run = newestFinished(drills, source);
        return run && run.checks.length > 0 ? <Checks key={source} run={run} /> : null;
      })}
      <div className="callout callout-note">
        <div className="ctitle">images</div>
        <p>
          {imagesCopied
            ? "The GitHub backup holds the images too, and an import brings back the ones this server lacks."
            : "The GitHub backup lists images but does not copy them. Turn on the copy above, or keep the uploads folder in your own backups."}{" "}
          The drill fails when a post points at an image that is gone.
        </p>
      </div>
    </section>
  );
}

function SourceRow({ source, drills, now }: { source: DrillSource; drills: DrillRun[]; now: Date }) {
  const open = drills.find((drill) => drill.source === source && drill.state !== "done");
  const done = newestFinished(drills, source);
  const [text, color] = open
    ? [open.state === "queued" ? "queued · waiting for the server" : "running…", "var(--dim)"]
    : done
      ? [`${done.ok ? "passed" : "failed"} · ${relativeTime(done.finished_at ?? done.requested_at, now)}`, done.ok ? "var(--grn)" : "var(--bad)"]
      : ["not run yet", "var(--dim)"];
  return (
    <div>
      <span>{SOURCE_LABELS[source]}</span>
      <b style={{ color }}>{text}</b>
    </div>
  );
}

function Checks({ run }: { run: DrillRun }) {
  return (
    <div>
      <p className="k-cap">{SOURCE_LABELS[run.source]}</p>
      {run.checks.map((check) => (
        <div key={check.name} className={check.ok ? "set-chk" : "set-chk bad"}>
          <StepMark state={check.ok ? "done" : "failed"} />
          <span>{check.name}</span>
          <small>{check.detail}</small>
        </div>
      ))}
      {run.error && !run.checks.some((check) => !check.ok) && <ErrorNote>{run.error}</ErrorNote>}
    </div>
  );
}

/** The aside list: every drill, what it restored, and why it failed. Nothing is said about drills not read yet. */
export function DrillList({ drills }: { drills: DrillRun[] | undefined }) {
  if (!drills) return null;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Drills</span>
      </h5>
      {drills.length === 0 && <EmptyState title="No drill has run yet" query="restore_drills" text="Each drill and what it restored are listed here." />}
      {drills.map((drill) => {
        const outcome = drillOutcome(drill);
        return (
          <div key={drill.id} className="set-run">
            <span className="cap">{shortDate(drill.requested_at)} · {drill.trigger === "schedule" ? "scheduled" : "manual"}</span>
            <span
              className={outcome.tone === "ok" ? "k-pill c k-st-pub" : outcome.tone === "bad" ? "k-pill c" : "k-pill"}
              style={outcome.tone === "ok" ? GREEN : outcome.tone === "bad" ? BAD : undefined}
            >
              {outcome.label}
            </span>
            <small>
              {drill.source === "content" ? "content backup" : "database dump"}
              {drill.backup_ref && ` · ${drill.backup_ref.length > 20 ? drill.backup_ref.slice(0, 7) : drill.backup_ref}`}
              {drill.state === "queued" && " · waits for the server's drill cron job"}
              {drill.ok === false && drill.error && ` · ${drill.error}`}
            </small>
          </div>
        );
      })}
    </section>
  );
}
