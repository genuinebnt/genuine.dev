"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { SmoothFill } from "../../SmoothFill";
import { formatTime } from "../../../lib/dates";
import { getCapacity, fullness, millis, runsByClass, tone, type Capacity } from "../../../lib/agent/capacity";
import { formatBytes } from "../../../lib/admin/media";

/** How often the figures are asked for while the page is open and visible: they are numbers kept in memory, so this is cheap. */
const REFRESH_MS = 5_000;

const TONE_COLOR = { ok: "var(--grn)", warn: "var(--warn)", bad: "var(--bad)" } as const;

/**
 * What the assistant is doing to the server right now (board: Agent, "Settings · AI · Capacity"; it moved here with docs/redesign/AiUsage.html): runs by class, how long a
 * question waits before its request leaves, the memory the runs hold, whether the async workers ever stall, the limit on model
 * calls, and what was refused or held back on purpose.
 */
export function CapacityPanel() {
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    let controller = new AbortController();
    const load = async () => {
      controller = new AbortController();
      try {
        setCapacity(await getCapacity(controller.signal));
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
      if (document.visibilityState === "visible") timer = window.setTimeout(() => void load(), REFRESH_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        window.clearTimeout(timer);
        void load();
      }
    };
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <section className="ly-pn cap" aria-label="The assistant on this server">
      <h5 className="ly-pnh">
        <span>The assistant on this server</span>
        {failed && <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>out of date</span>}
      </h5>
      <p>What it is using right now, apart from the time the model takes to answer.</p>
      {capacity && <Figures capacity={capacity} />}
    </section>
  );
}

function Figures({ capacity }: { capacity: Capacity }) {
  const startTone = tone(capacity.start_delay_p99_ms, capacity.start_delay_budget_ms);
  const stallTone = tone(capacity.event_loop_stall_ms, capacity.event_loop_limit_ms);
  const memory = fullness(capacity.memory_used_bytes, capacity.memory_budget_bytes);
  const calls = capacity.model_calls;
  return (
    <>
      <div className="ly-kv ax-kv">
        <div>
          <span>Runs now</span>
          <b>
            {capacity.runs_now}
            <small className="cap-of"> {runsByClass(capacity.classes)}{capacity.visitor_runs > 0 ? ` · ${capacity.visitor_runs} from visitors` : ""}</small>
          </b>
        </div>
        <div>
          <span>Start delay p99</span>
          <b style={{ color: TONE_COLOR[startTone] }}>
            {millis(capacity.start_delay_p99_ms)}
            <small className="cap-of"> budget {millis(capacity.start_delay_budget_ms)}</small>
          </b>
        </div>
        <div>
          <span>Memory for runs</span>
          <b>
            {formatBytes(capacity.memory_used_bytes)}
            <small className="cap-of"> of {formatBytes(capacity.memory_budget_bytes)}</small>
          </b>
        </div>
        <div>
          <span>Event-loop stall</span>
          <b style={{ color: TONE_COLOR[stallTone] }}>
            {millis(capacity.event_loop_stall_ms)}
            <small className="cap-of"> worst in 1 h · limit {millis(capacity.event_loop_limit_ms)}</small>
          </b>
        </div>
      </div>
      <div className="cap-bars">
        {capacity.classes.map((row) => (
          <Bar
            key={row.class}
            label={row.class}
            percent={fullness(row.live, row.limit)}
            note={`${row.live} / ${row.limit}${row.class === "background" ? (capacity.owner_typing ? " · paused, you are typing" : " · paused when you type") : ""}`}
          />
        ))}
        <Bar label="memory" percent={memory} note={`${memory}%`} />
        <Bar label="model limit" percent={fullness(calls.in_flight, calls.limit)} note={`${calls.in_flight} of ${calls.limit} · adaptive, up to ${calls.max}`} />
      </div>
      <h6 className="cap-h">Recent decisions</h6>
      {capacity.decisions.length === 0 ? (
        <p>Nothing has been refused or held back.</p>
      ) : (
        <div className="cap-log">
          {capacity.decisions.map((decision) => (
            <div key={`${decision.at_ms}-${decision.what}`}>
              <span>{formatTime(decision.at_ms, { local: true, seconds: true })}</span>
              <span>{decision.what}</span>
              <span data-tip={decision.why}>{decision.why}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Bar({ label, percent, note }: { label: string; percent: number; note: string }) {
  return (
    <div className="cap-bar">
      <span>{label}</span>
      <div className="k-rdbar">
        <i>
          <SmoothFill percent={percent} />
        </i>
      </div>
      <small>{note}</small>
    </div>
  );
}
