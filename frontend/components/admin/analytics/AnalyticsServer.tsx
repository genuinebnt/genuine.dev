"use client";

import RollingNumber from "../../ui/RollingNumber";
import { useEffect, useState, type CSSProperties } from "react";
import {
  SERVER_RANGES,
  compactNumber,
  fetchServer,
  formatBytes,
  peak,
  shortDuration,
  shortSpan,
  stepAgo,
  type Server,
  type ServerRange,
} from "../../../lib/admin/analytics";
import AnalyticsHead from "./AnalyticsHead";
import BackupsPanel from "./BackupsPanel";
import { CapacityPanel } from "./CapacityPanel";
import ErrorsPanel from "./ErrorsPanel";
import JobsPanel from "./JobsPanel";
import { Gauge, Kpi, LineChart } from "./charts";
import { gaugeLevel } from "../../../lib/admin/liveMotion";
import EmptyState from "../../ui/EmptyState";
import { formatDateTime } from "../../../lib/dates";
import { usePhone } from "../../../lib/phone";
import { useStepPick } from "./liveHooks";
import { FestivalLayer } from "../../FestivalLayer";
import { ColumnsWaiting } from "@/components/ui/Skeleton";

/** The live log says "every 15 s"; the whole view refreshes with it. */
const REFRESH_MS = 15_000;
/** The response-time budget the chart draws as a dashed line. */
const BUDGET_MS = 200;
const fnc = { "--c": "var(--fnc)" } as CSSProperties;

function useServer(range: ServerRange) {
  const [data, setData] = useState<Server | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetchServer(range)
        .then((next) => {
          if (!live) return;
          setData(next);
          setFailed(false);
        })
        .catch(() => live && setFailed(true));
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [range]);
  return { data, failed };
}

const percent = (value: number) => `${Math.round(value)}%`;
const milliseconds = (value: number) => `${Math.round(value)} ms`;
const pct = (used: number, total: number) => (total > 0 ? Math.round((used / total) * 100) : 0);
const AXIS: Record<ServerRange, [string, string, string]> = {
  "1h": ["-60 min", "-30 min", "now"],
  "6h": ["-6 h", "-3 h", "now"],
  "24h": ["-24 h", "-12 h", "now"],
};

/** The Server view of the Analytics board. */
export default function AnalyticsServer() {
  const [range, setRange] = useState<ServerRange>("1h");
  const { data, failed } = useServer(range);
  const phone = usePhone();
  const now = data?.now;

  const tiles = now && (
    <>
      <div className="ly-tl">
        <em>Host CPU</em>
        <strong>
          <RollingNumber value={Math.round(now.cpu_pct)} />
          <span>%</span>
        </strong>
        <small>{now.load ? `load ${now.load.map((l) => l.toFixed(2)).join(" ")}` : "no load average"}</small>
      </div>
      <div className="ly-tl">
        <em>Host memory</em>
        <strong>
          <RollingNumber value={pct(now.mem_used_bytes, now.mem_total_bytes)} />
          <span>%</span>
        </strong>
        <small>
          {formatBytes(now.mem_used_bytes)} of {formatBytes(now.mem_total_bytes)}
        </small>
      </div>
      <div className="ly-tl">
        <em>Host disk</em>
        <strong>
          {pct(now.disk_used_bytes, now.disk_total_bytes)}
          <span>%</span>
        </strong>
        <small>{formatBytes(now.disk_total_bytes - now.disk_used_bytes)} free</small>
      </div>
    </>
  );

  return (
    <div className="ly-page">
      <AnalyticsHead view="server" tiles={tiles} />
      {failed && !data && <EmptyState failed title="Couldn’t load the figures" text="Retrying every 15 seconds." />}
      {/* The records do not come from the sampler, so they still show when its figures do not. */}
      {failed && !data && <Records />}
      {!data && !failed && <ColumnsWaiting of="the figures" right />}
      {data && (
        <div className="ly-lay">
          <aside className="ly-lp" data-panel="left">
            <section className="ly-pn ax-range">
              <h5 className="ly-pnh">
                <span>Range</span>
              </h5>
              <div className="k-seg mono ax-seg">
                {SERVER_RANGES.map((r) => (
                  <button key={r} type="button" className={r === range ? "on" : ""} style={fnc} onClick={() => setRange(r)}>
                    {r}
                  </button>
                ))}
              </div>
              <p>Sampled every minute, kept for a day.</p>
            </section>
            {!phone && <Health data={data} />}
            <FestivalLayer />
          </aside>

          <div className="ly-cp" data-panel-main>
            <ServerKpis data={data} />
            <div className="ax-grid">
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>CPU and load</span>
                  <span className="ax-leg">
                    <i style={{ background: "var(--grn)" }} />
                    cpu % <i style={{ background: "var(--warn)" }} />
                    load ×10
                  </span>
                </h5>
                <LineChart
                  key={range}
                  label="CPU and load"
                  max={100}
                  series={[
                    { name: "cpu", values: data.series.cpu_pct, color: "var(--grn)", text: percent },
                    { name: "load", values: data.series.load.map((l) => (l === null ? null : l * 10)), color: "var(--warn)", text: (v) => (v / 10).toFixed(2) },
                  ]}
                  when={(step) => stepAgo(range, step, data.series.cpu_pct.length)}
                />
                <Axis range={range} />
              </section>
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Memory and swap</span>
                  <span className="ax-leg">
                    <i style={{ background: "var(--vio)" }} />
                    used <i style={{ background: "var(--bad)" }} />
                    swap
                  </span>
                </h5>
                <LineChart
                  key={range}
                  label="Memory and swap"
                  max={100}
                  series={[
                    { name: "used", values: data.series.mem_pct, color: "var(--vio)", fill: true, text: percent },
                    { name: "swap", values: data.series.swap_pct, color: "var(--bad)", text: percent },
                  ]}
                  when={(step) => stepAgo(range, step, data.series.mem_pct.length)}
                />
                <Axis range={range} />
              </section>
            </div>
            {phone && <Health data={data} />}
            <ApiProcess data={data} />
            <div className="ax-grid">
              <RequestBars data={data} range={range} />
              <Database data={data} />
            </div>
            <ResponseTime data={data} range={range} />
            <CapacityPanel />
            {now && (
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Host disk</span>
                  <span className="ax-note">root</span>
                </h5>
                <Gauge percent={pct(now.disk_used_bytes, now.disk_total_bytes)} />
                <p>
                  {formatBytes(now.disk_used_bytes)} used of {formatBytes(now.disk_total_bytes)} ·{" "}
                  {formatBytes(now.disk_total_bytes - now.disk_used_bytes)} free
                </p>
              </section>
            )}
            {now?.data_disk && (
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Postgres volume</span>
                  <span className="ax-note">host</span>
                </h5>
                <Gauge percent={pct(now.data_disk.used_bytes, now.data_disk.total_bytes)} />
                <p>
                  {formatBytes(now.data_disk.used_bytes)} used of {formatBytes(now.data_disk.total_bytes)} ·{" "}
                  {formatBytes(now.data_disk.total_bytes - now.data_disk.used_bytes)} free
                </p>
              </section>
            )}
            <Records />
          </div>

          <aside className="ly-rp" data-panel="right">
            <section className="ly-pn">
              <h5 className="ly-pnh">
                <span>Live log</span>
                <span className="ax-live">
                  <i />
                  every 15 s
                </span>
              </h5>
              {data.log.length === 0 ? (
                <EmptyState title="No requests yet" query="requests" text="Requests the API serves are listed here as they arrive." />
              ) : (
                <div className="ax-log">
                  {data.log.map((row, i) => (
                    <div key={i}>
                      <em className={row.status >= 500 ? "e5" : row.status >= 400 ? "e4" : row.status >= 300 ? "e3" : ""}>
                        {row.status}
                      </em>
                      <span>
                        {row.method} {row.path}
                      </span>
                      <small>{row.latency_ms} ms</small>
                    </div>
                  ))}
                </div>
              )}
            </section>
            {data.host && (
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Running build</span>
                </h5>
                <div className="ly-kv ax-kv">
                  {now?.host_uptime_secs != null && (
                    <div>
                      <span>Host up</span>
                      <b>{shortSpan(now.host_uptime_secs * 1000)}</b>
                    </div>
                  )}
                  <div>
                    <span>Build</span>
                    <b>{data.host.build ?? "local"}</b>
                  </div>
                  <div>
                    <span>Up</span>
                    <b>{shortDuration(new Date(data.host.started_at), new Date())}</b>
                  </div>
                  <div>
                    <span>Started</span>
                    <b>
                      {formatDateTime(data.host.started_at, { local: true })}
                    </b>
                  </div>
                </div>
              </section>
            )}
            <section className="ly-pn">
              <h5 className="ly-pnh">
                <span>Where these come from</span>
              </h5>
              <div className="ly-kv ax-kv">
                <div>
                  <span>Host</span>
                  <b>/proc every minute</b>
                </div>
                <div>
                  <span>API process</span>
                  <b>/proc/self</b>
                </div>
                <div>
                  <span>Requests</span>
                  <b>counted by the API</b>
                </div>
              </div>
            </section>
            <FestivalLayer />
          </aside>
        </div>
      )}
    </div>
  );
}

function Records() {
  return (
    <div className="ax-grid">
      <JobsPanel />
      <ErrorsPanel />
      <BackupsPanel />
    </div>
  );
}

function Axis({ range }: { range: ServerRange }) {
  return (
    <div className="k-axis">
      {AXIS[range].map((label) => (
        <span key={label}>{label}</span>
      ))}
    </div>
  );
}

function Health({ data }: { data: Server }) {
  const { host, health } = data;
  const chip = (ok: boolean | null, label: string) => (
    <span className={ok === null ? "off" : ok ? "ok" : "bad"}>{label}</span>
  );
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Health</span>
      </h5>
      {host && (
        <div className="ly-kv ax-kv">
          <div>
            <span>Host</span>
            <b>{host.name ?? "unknown"}</b>
          </div>
          <div>
            <span>OS</span>
            <b>{host.os ?? "unknown"}</b>
          </div>
          <div>
            <span>Kernel</span>
            <b>{host.kernel ?? "unknown"}</b>
          </div>
          <div>
            <span>CPUs</span>
            <b>{host.cpus}</b>
          </div>
          <div>
            <span>App</span>
            <b>
              {host.build ?? "local"} · up {shortDuration(new Date(host.started_at), new Date())}
            </b>
          </div>
        </div>
      )}
      <div className="ax-ok">
        {chip(true, "API ok")}
        {chip(health.database, health.database ? `DB ok · ${health.connections} conn` : "DB down")}
        {chip(health.mailer ? true : null, health.mailer ? "Mailer ok" : "Mailer log only")}
      </div>
    </section>
  );
}

export function ServerKpis({ data }: { data: Server }) {
  const { now, series, requests } = data;
  const memNote = now ? `${formatBytes(now.mem_used_bytes)} of ${formatBytes(now.mem_total_bytes)}` : "";
  const numbers = (values: (number | null)[]) => values.map((v) => v ?? 0);
  return (
    <div className="ax-kpis">
      <Kpi
        label="Host CPU"
        value={now ? <><RollingNumber value={Math.round(now.cpu_pct)} />%</> : "–"}
        spark={numbers(series.cpu_pct)}
        level={now ? gaugeLevel(now.cpu_pct) : undefined}
        color="var(--grn)"
        note={`${data.host?.cpus ?? "?"} CPUs`}
      />
      <Kpi
        label="Host memory"
        value={now ? <><RollingNumber value={pct(now.mem_used_bytes, now.mem_total_bytes)} />%</> : "–"}
        spark={numbers(series.mem_pct)}
        level={now ? gaugeLevel(pct(now.mem_used_bytes, now.mem_total_bytes)) : undefined}
        color="var(--vio)"
        note={memNote}
      />
      <Kpi
        label="Load"
        value={now?.load ? now.load[0].toFixed(2) : "–"}
        spark={numbers(series.load)}
        color="var(--warn)"
        note={now?.load ? `5 min ${now.load[1].toFixed(2)}, 15 min ${now.load[2].toFixed(2)}` : "1 minute"}
      />
      <Kpi
        label="Requests"
        value={<RollingNumber value={requests.total} format={(n) => compactNumber(Math.round(n))} />}
        spark={requests.steps.map((s) => s.requests)}
        color="var(--acc)"
        note={`${requests.errors} errors · ${Math.round(requests.avg_ms)} ms avg`}
      />
    </div>
  );
}

/** The API's own process: what the app can report about itself from inside its container. */
function ApiProcess({ data }: { data: Server }) {
  const process = data.process;
  if (!process) return null;
  const memTotal = data.now?.mem_total_bytes ?? 0;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>The API process</span>
        <span className="ax-note">/proc/self</span>
      </h5>
      <div className="ax-tbl" role="table" aria-label="The API process">
        <div className="ax-tr th proc" role="row">
          <span>Process</span>
          <span>CPU · one core</span>
          <span>Memory</span>
          <span>Threads</span>
          <span>Open files</span>
          <span>Up</span>
        </div>
        <div className="ax-tr proc" role="row">
          <b>genuine-dev</b>
          <span className="ax-bar" data-cap="CPU, of one core">
            <i style={{ width: `${Math.min(100, process.cpu_pct)}%`, background: "var(--grn)" }} />
            <small>{process.cpu_pct.toFixed(1)}%</small>
          </span>
          <span className="ax-bar" data-cap="Memory">
            <i style={{ width: `${pct(process.mem_bytes, memTotal)}%`, background: "var(--vio)" }} />
            <small>{formatBytes(process.mem_bytes)}</small>
          </span>
          <span className="ax-mono" data-cap="Threads">{process.threads ?? "–"}</span>
          <span className="ax-mono" data-cap="Open files">{process.open_files ?? "–"}</span>
          <span className="ax-mono ax-dim" data-cap="Up">
            {data.host ? shortDuration(new Date(data.host.started_at), new Date()) : "–"}
          </span>
        </div>
      </div>
    </section>
  );
}

function RequestBars({ data, range }: { data: Server; range: ServerRange }) {
  const steps = data.requests.steps;
  const top = peak(steps.map((s) => s.requests));
  // A mouse reads a bar in its tooltip; a finger in the panel's header.
  const { picked, handlers } = useStepPick(steps.length, { mouse: false });
  const figures = (s: (typeof steps)[number]) => `${s.requests} requests${s.errors ? ` · ${s.errors} errors` : ""}`;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Requests per {range === "1h" ? "minute" : `${range === "6h" ? 6 : 24} minutes`}</span>
        <span className="ax-note" aria-live={picked === null ? "off" : "polite"}>
          {picked !== null && steps[picked] ? `${stepAgo(range, picked, steps.length)} · ${figures(steps[picked])}` : `${data.requests.last_day.toLocaleString()} in 24h`}
        </span>
      </h5>
      <div className="ax-bars" aria-label="Requests per step" {...handlers}>
        {steps.map((s, i) => (
          <i
            key={i}
            className={s.errors > 0 ? "err" : ""}
            style={{ height: `${(s.requests / top) * 100}%` }}
            data-picked={picked === i ? "" : undefined}
            data-tip={figures(s)}
          />
        ))}
      </div>
      <Axis range={range} />
    </section>
  );
}

function Database({ data }: { data: Server }) {
  const db = data.database;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Database</span>
        <span className="ax-note">postgres · pgvector</span>
      </h5>
      {db ? (
        <div className="ly-kv ax-kv">
          <div>
            <span>Size</span>
            <b>{formatBytes(db.size_bytes)}</b>
          </div>
          <div>
            <span>Connections</span>
            <b>
              {data.health.connections} / {data.health.max_connections}
            </b>
          </div>
          <div>
            <span>documents</span>
            <b>{db.documents.toLocaleString()}</b>
          </div>
          <div>
            <span>chunks (embeddings)</span>
            <b>{db.chunks.toLocaleString()}</b>
          </div>
          <div>
            <span>page_views</span>
            <b>{db.page_views.toLocaleString()}</b>
          </div>
        </div>
      ) : (
        <EmptyState title="The database didn’t answer" text="Its size and connections appear here once it does." />
      )}
    </section>
  );
}


function ResponseTime({ data, range }: { data: Server; range: ServerRange }) {
  const steps = data.requests.steps;
  const p50 = steps.map((s) => s.p50_ms);
  const p95 = steps.map((s) => s.p95_ms);
  const p99 = steps.map((s) => s.p99_ms);
  const max = Math.max(BUDGET_MS * 1.6, peak(p99));
  const median = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
    return known.length ? Math.round(known[Math.floor(known.length / 2)]) : null;
  };
  const label = (name: string, values: (number | null)[]) => {
    const typical = median(values);
    return typical === null ? name : `${name} ${typical} ms`;
  };
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Response time</span>
        <span className="ax-leg">
          <i style={{ background: "var(--grn)" }} />
          {label("p50", p50)} <i style={{ background: "var(--warn)" }} />
          {label("p95", p95)} <i style={{ background: "var(--bad)" }} />
          {label("p99", p99)}
        </span>
      </h5>
      <LineChart
        key={range}
        label="Response time percentiles"
        max={max}
        budget={BUDGET_MS}
        series={[
          { name: "p99", values: p99, color: "var(--bad)", text: milliseconds },
          { name: "p95", values: p95, color: "var(--warn)", text: milliseconds },
          { name: "p50", values: p50, color: "var(--grn)", fill: true, text: milliseconds },
        ]}
        when={(step) => stepAgo(range, step, steps.length)}
      />
      <div className="k-axis">
        <span>{AXIS[range][0]}</span>
        <span>budget {BUDGET_MS} ms ┄</span>
        <span>now</span>
      </div>
      {data.routes.length > 0 && (
        <div className="ax-tbl" role="table" aria-label="Slowest routes" style={{ marginTop: 6 }}>
          <div className="ax-tr th route" role="row">
            <span>Slowest routes</span>
            <span>p95</span>
            <span>p99</span>
            <span>Calls</span>
          </div>
          {data.routes.map((r) => {
            const color = r.p95_ms > BUDGET_MS ? "var(--bad)" : r.p95_ms > 60 ? "var(--warn)" : "var(--grn)";
            return (
              <div key={`${r.method} ${r.path}`} className="ax-tr route" role="row">
                <b className="ax-mono" style={{ fontWeight: 600 }}>
                  {r.method} {r.path}
                </b>
                <span className="ax-bar">
                  <i style={{ width: `${Math.min(100, r.p95_ms / 2)}%`, background: color }} />
                  <small data-cap="p95">{Math.round(r.p95_ms)} ms</small>
                </span>
                <span className="ax-mono" data-cap="p99">{Math.round(r.p99_ms)} ms</span>
                <span className="ax-mono ax-dim" data-cap="calls">{compactNumber(r.calls)}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
