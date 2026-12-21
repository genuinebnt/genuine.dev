import type { CSSProperties, ReactNode } from "react";
import EmptyState from "../ui/EmptyState";
import { LiveHealth } from "./LiveHealth";
import {
  dayBarHeight, formatUptime, relativeAge, restoreDrillLine, shortDuration, siteState,
  type DeployOutcome, type SiteState, type StatusHistory,
} from "../../lib/siteStatus";

const HEADLINES: Record<SiteState, { tone: string; title: ReactNode; lede: string }> = {
  operational: {
    tone: "var(--grn)",
    title: <>All systems <em className="rgb">operational.</em></>,
    lede: "Checked every minute from outside the server.",
  },
  down: {
    tone: "var(--bad)",
    title: <>The site is <em className="rgb">not answering.</em></>,
    lede: "Two checks in a row failed. This page stays up and updates when the site answers again.",
  },
  stale: {
    tone: "var(--warn)",
    title: <>Waiting for the next <em className="rgb">check.</em></>,
    lede: "No check has arrived in the last few minutes, so the site's state is not known.",
  },
};

const OUTCOME_LABEL: Record<DeployOutcome, { label: string; className: string }> = {
  live: { label: "Live", className: "running" },
  failed: { label: "Failed", className: "exited" },
  rolled_back: { label: "Rolled back", className: "exited" },
};

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

function dayAndLength(startedAt: string, endedAt: string | null): string {
  const day = new Date(startedAt).toLocaleDateString("en-GB", { month: "short", day: "numeric", timeZone: "UTC" });
  if (!endedAt) return `since ${clock(startedAt)}`;
  const minutes = Math.max(1, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60000));
  return `${day} · ${minutes} min`;
}

/** The public status page (docs/redesign Status board): uptime, deploys, incidents and backup health. */
export function SiteStatus({ history, now }: { history: StatusHistory; now: number }) {
  const state = siteState(history, now);
  const { tone, title, lede } = HEADLINES[state];
  const probe = history.latest_probe;
  const running = history.deploys.find((deploy) => deploy.outcome === "live");
  const drill = restoreDrillLine(history.restore_drill, now);

  return (
    <div className="ly-page su">
      <div className="k-eyebrow" style={{ "--c": tone } as CSSProperties}>
        <span className="dot ping" />
        Status
      </div>
      <h1 className="ly-h1">{title}</h1>
      <p className="su-lede">{probe ? `${lede} Last check ${relativeAge(probe.at, now)}.` : lede}</p>

      <div className="ax-kpis">
        <div className="ax-kpi"><em>Uptime · 30 days</em><strong>{formatUptime(history.uptime_30)}</strong></div>
        <div className="ax-kpi"><em>Uptime · 90 days</em><strong>{formatUptime(history.uptime_90)}</strong></div>
        <div className="ax-kpi">
          <em>Response</em>
          <strong style={state === "down" ? { color: "var(--bad)" } : undefined}>
            {probe?.ok && probe.latency_ms !== null ? `${probe.latency_ms} ms` : probe && !probe.ok ? "no reply" : "–"}
          </strong>
          {probe && <small>last check {clock(probe.at)} UTC</small>}
        </div>
        <div className="ax-kpi">
          <em>Running</em>
          <strong>{running?.sha ?? "–"}</strong>
          {running && <small>deployed {relativeAge(running.finished_at, now)}</small>}
        </div>
      </div>

      <LiveHealth siteMs={probe?.ok && probe.latency_ms !== null ? probe.latency_ms : null} />

      <section className="ly-pn">
        <h5 className="ly-pnh">
          <span>Last 90 days</span>
          <span className="ax-leg"><i style={{ background: "var(--grn)" }} />up <i style={{ background: "var(--bad)" }} />down</span>
        </h5>
        <div className="su-strip" role="img" aria-label="Daily uptime for the last 90 days">
          {history.days.map((entry) => (
            <i
              key={entry.day}
              className={entry.uptime !== null && entry.uptime < 100 ? "bad" : entry.uptime === null ? "none" : undefined}
              style={{ "--h": `${dayBarHeight(entry.uptime)}%` } as CSSProperties}
              data-tip={`${entry.day} · ${entry.uptime === null ? "no checks" : formatUptime(entry.uptime)}`}
            />
          ))}
        </div>
        <div className="ax-ax"><span>90 days ago</span><span>today</span></div>
      </section>

      <div className="ax-grid">
        <section className="ly-pn">
          <h5 className="ly-pnh"><span>Deploys</span><span className="ax-leg">latest first</span></h5>
          {history.deploys.length === 0 ? (
            <EmptyState title="No deploys recorded yet" text="Each release shows here once it has gone out." />
          ) : (
            <div className="ax-tbl" role="table" aria-label="Deploys">
              <div className="ax-tr th su-tr" role="row"><span>Build</span><span>When</span><span>Result</span><span>Took</span></div>
              {history.deploys.map((deploy) => {
                const outcome = OUTCOME_LABEL[deploy.outcome];
                return (
                  <div key={`${deploy.sha}-${deploy.finished_at}`} className="ax-tr su-tr" role="row">
                    <b>{deploy.sha}</b>
                    <span className="ax-mono">{relativeAge(deploy.finished_at, now)}</span>
                    <span><em className={`ax-st ${outcome.className}`}>{outcome.label}</em></span>
                    <span className="ax-mono ax-dim">{shortDuration(deploy.seconds)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="ly-pn">
          <h5 className="ly-pnh"><span>Incidents</span><span className="ax-leg">last 90 days</span></h5>
          {history.incidents.length === 0 ? (
            <EmptyState className="su-none" title="No incidents" text="The site has answered every check for the last 90 days." />
          ) : (
            history.incidents.map((incident) => (
              <div key={incident.started_at} className={incident.ended_at ? "su-inc" : "su-inc open"}>
                <div className="su-inch">
                  <em className={incident.ended_at ? "ax-st running" : "ax-st exited"}>{incident.ended_at ? "Resolved" : "Ongoing"}</em>
                  <time dateTime={incident.started_at}>{dayAndLength(incident.started_at, incident.ended_at)}</time>
                </div>
                <b>{incident.title}</b>
                <p>{incident.body}</p>
              </div>
            ))
          )}
        </section>
      </div>

      {history.backup && (
        <section className="ly-pn">
          <h5 className="ly-pnh"><span>Backups</span></h5>
          <div className="ly-kv su-kv">
            <div>
              <span>Last dump</span>
              <b style={{ color: history.backup.ok ? "var(--grn)" : "var(--bad)" }}>
                {history.backup.ok ? relativeAge(history.backup.dumped_at, now) : "failed"}
              </b>
            </div>
            <div>
              <span>Restore check</span>
              <b style={{ color: history.backup.restore_ok === false ? "var(--bad)" : history.backup.restore_ok ? "var(--grn)" : "var(--dim)" }}>
                {history.backup.restore_ok === null
                  ? "not run yet"
                  : history.backup.restore_ok
                    ? `passed · ${relativeAge(history.backup.restore_checked_at ?? history.backup.dumped_at, now)}`
                    : "failed"}
              </b>
            </div>
            <div>
              <span>Restore drill</span>
              <b style={{ color: drill.tone === "ok" ? "var(--grn)" : drill.tone === "bad" ? "var(--bad)" : "var(--dim)" }}>{drill.text}</b>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
