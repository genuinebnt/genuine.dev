"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { formatCost } from "../../../../lib/admin/aiSettings";
import {
  FAILURE_WORDS,
  WHOLE_LOG,
  countText,
  deltaText,
  keyTitle,
  providerName,
  requestsText,
  shareText,
  waitText,
  type JobKey,
  type UsageJob,
  type UsageKey,
  type UsageMeter,
  type UsageReport,
  type UsageView,
} from "../../../../lib/admin/aiUsage";
import { adminGetAiFeatures, adminPutAiFeatures, type AiFeature } from "../../../../lib/admin/client";
import { keptRows, adminOutcomes, type KeptRow } from "../../../../lib/admin/outcomes";
import { useAgentInsights } from "../../../../lib/admin/useAgentInsights";
import { formatTime } from "../../../../lib/dates";
import { failureWords } from "../../../../lib/failureWords";
import { usePhone } from "../../../../lib/phone";
import { showToast } from "../../../../lib/toast";
import RollingNumber from "../../../ui/RollingNumber";
import { Switch } from "../../../ui/Switch";
import { InsightLines } from "../../InsightLines";
import { Kpi } from "../charts";
import AiUsageChart from "./AiUsageChart";

const WEEK_MS = 7 * 86_400_000;
/** The page points at three things at most; a phone starts with one. */
const MOST_INSIGHTS = 3;

/** The overview: what is worth doing, the figures, what used them, what runs by itself, and how close the key is to its limits. */
export default function AiOverview({ data, compare, show, reload }: { data: UsageReport; compare: boolean; show: (change: Partial<UsageView>) => void; reload: () => Promise<void> }) {
  const openLog = (narrow: Partial<UsageView>) => show({ ...WHOLE_LOG, ...narrow, view: "log" });
  return (
    <>
      <div className="k-ly-cp" data-panel-main>
        {data.key?.used_up ? <UsedUp dayEnds={data.key.day_ends} /> : <WorthDoing data={data} reload={reload} />}
        <Figures data={data} compare={compare} />
        <AiUsageChart data={data} openLog={openLog} />
        <Jobs data={data} reload={reload} />
      </div>
      <aside className="k-ly-rp" data-panel="right">
        {data.key && <KeyPanel usage={data.key} />}
        <Cost data={data} />
        <DidNotWork data={data} openLog={openLog} />
        {!isNew(data) && <WorthIt />}
      </aside>
    </>
  );
}

/** Under a week of requests: too little to see a pattern in, or to judge anything by. */
const isNew = (data: UsageReport) => data.first_at === null || Date.now() - Date.parse(data.first_at) < WEEK_MS;

function Panel({ title, note, className, id, children }: { title: string; note?: ReactNode; className?: string; id?: string; children: ReactNode }) {
  return (
    <section className={className ? `k-pn ${className}` : "k-pn"} id={id}>
      <h5 className="k-pnh">
        <span>{title}</span>
        {note !== undefined && <span className="ax-note">{note}</span>}
      </h5>
      {children}
    </section>
  );
}

function UsedUp({ dayEnds }: { dayEnds: string }) {
  return (
    <div className="aiu-out" role="status">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 2 1.8 13.2h12.4L8 2Zm0 4.4v3M8 11.3v.1" />
      </svg>
      <span>
        <b>Today’s requests are used up.</b> Answers and suggestions start again at {formatTime(dayEnds, { local: true })}. Writing, publishing and reading work as always.
      </span>
    </div>
  );
}

function WorthDoing({ data, reload }: { data: UsageReport; reload: () => Promise<void> }) {
  const insights = useAgentInsights("ai");
  const phone = usePhone();
  const [all, setAll] = useState(false);
  const { state, pending } = insights;
  // What a card's button did, or its Undo took back, shows in the panels below at once.
  const did = Object.values(pending).filter((folded) => folded.what === "did").length;
  const [seen, setSeen] = useState(did);
  useEffect(() => {
    if (did === seen) return;
    setSeen(did);
    void reload();
  }, [did, seen, reload]);

  if (state.mode !== "agent") return null;
  const count = Math.min(state.data.insights.length, MOST_INSIGHTS);
  const waiting = state.data.insights.slice(0, MOST_INSIGHTS).filter((insight) => !pending[insight.key]).length;
  const shown = phone && !all ? 1 : MOST_INSIGHTS;
  return (
    <Panel title="Worth doing" note={count > 0 ? `${waiting} now` : undefined} className="aiu-do">
      {count === 0 ? (
        <p>{isNew(data) ? "Nothing to point out yet. It needs about a week of requests to see a pattern." : "Nothing to point out right now."}</p>
      ) : (
        <InsightLines insights={insights} most={shown} />
      )}
      {count > shown && (
        <button type="button" className="aiu-lk" onClick={() => setAll(true)}>
          Show {count - shown} more
        </button>
      )}
    </Panel>
  );
}

function Figures({ data, compare }: { data: UsageReport; compare: boolean }) {
  const { requests, tokens, wait, failed } = data;
  const total = tokens.sent + tokens.back;
  const change = (value: number, previous: number | null) => {
    const text = compare ? deltaText(value, previous) : null;
    return text && <span className="aiu-delta">{text}</span>;
  };
  const pace = data.step === "hour" ? "in 24 hours" : `${countText(requests.value / Math.max(1, daysCounted(data)))} a day`;
  return (
    <div className="ax-kpis aiu-figures">
      <Kpi
        label="Requests"
        value={
          <>
            <RollingNumber value={requests.value} format={countText} />
            {change(requests.value, requests.previous)}
          </>
        }
        spark={requests.spark}
        color="var(--acc)"
        note={pace}
      />
      <Kpi
        label="Tokens"
        value={
          <>
            <RollingNumber value={total} format={countText} />
            {change(total, tokens.previous)}
          </>
        }
        spark={tokens.spark}
        color="var(--vio)"
        note={total > 0 ? `${((tokens.sent / total) * 100).toFixed(1)}% sent, ${((tokens.back / total) * 100).toFixed(1)}% back` : "none yet"}
      />
      <Kpi
        label="Usual wait"
        value={waitText(wait.usual_ms)}
        // A step nobody waited in keeps the height of the one before it: the line is about waiting, not about quiet.
        spark={carried(wait.spark)}
        color="var(--fnc)"
        note={wait.slow_ms === null ? "nothing was timed" : `1 in 10 takes ${waitText(wait.slow_ms)} or more`}
      />
      <Kpi
        label="Didn’t work"
        value={
          <>
            <RollingNumber value={failed.value} format={countText} />
            {change(failed.value, failed.previous)}
          </>
        }
        spark={failed.spark}
        color="var(--bad)"
        note={`${shareText(failed.value, requests.value)} of requests`}
      />
    </div>
  );
}

/** How many days of the range have requests to speak of: a site that started counting on Monday has no month to divide by. */
function daysCounted(data: UsageReport): number {
  const days = data.steps.length;
  if (!data.first_at) return days;
  return Math.min(days, Math.max(1, Math.ceil((Date.now() - Date.parse(data.first_at)) / 86_400_000)));
}

function carried(values: (number | null)[]): number[] {
  let last = values.find((value) => value !== null) ?? 0;
  return values.map((value) => (last = value ?? last));
}

const JOBS: Record<JobKey, { name: string; feature: AiFeature; when: string; useful: string }> = {
  search: { name: "Search index", feature: "passages", when: "Two minutes after you save a post", useful: "Text had changed in" },
  glossary: { name: "Glossary drafts", feature: "glossary", when: "When a published page changes", useful: "Found something in" },
  wording: { name: "Insight wording", feature: "brief", when: "Every hour, if something is new", useful: "Changed a card in" },
  assistant: { name: "Routines", feature: "agent", when: "At the times you set", useful: "" },
};
/** What waits while background work is held; saving a post still updates search. */
const HELD: readonly JobKey[] = ["glossary", "wording"];

function Jobs({ data, reload }: { data: UsageReport; reload: () => Promise<void> }) {
  // The one just pressed shows its new state while it is saved.
  const [pressed, setPressed] = useState<{ key: JobKey; on: boolean } | null>(null);

  // A link to the panel arrives before the figures do.
  useEffect(() => {
    if (window.location.hash === "#jobs") document.getElementById("jobs")?.scrollIntoView({ block: "center" });
  }, []);

  async function turn(job: UsageJob, on: boolean) {
    setPressed({ key: job.key, on });
    try {
      const features = await adminGetAiFeatures();
      const { feature } = JOBS[job.key];
      await adminPutAiFeatures({ ...features, features: features.features.map((row) => (row.feature === feature ? { ...row, on } : row)) });
      await reload();
    } catch (error) {
      showToast({ tone: "error", text: `${JOBS[job.key].name} was not switched`, detail: failureWords(error, "Try again in a moment.") });
    } finally {
      setPressed(null);
    }
  }

  const whenText = (job: UsageJob, on: boolean) => {
    if (!on) return "Off";
    if (data.held_until && HELD.includes(job.key)) return `Waits until ${formatTime(data.held_until, { local: true })}`;
    return job.key === "glossary" && data.glossary_weekly ? "On Mondays" : JOBS[job.key].when;
  };

  return (
    <Panel title="Runs by itself" note="the same switches as in Settings" className="aiu-jobs" id="jobs">
      <div className="aiu-tb">
        <div className="aiu-tr job head" aria-hidden="true">
          <span>Job</span>
          <span>Requests</span>
          <span>Tokens</span>
          <span>Was it useful</span>
          <span />
        </div>
        {data.jobs.map((job) => {
          const on = pressed?.key === job.key ? pressed.on : job.on;
          return (
            <div key={job.key} className="aiu-tr job">
              <span className="aiu-job">
                <b>{JOBS[job.key].name}</b>
                <small>{whenText(job, on)}</small>
              </span>
              <span>{countText(job.requests)}</span>
              <span>{countText(job.tokens)}</span>
              <span>{job.useful ? `${JOBS[job.key].useful} ${countText(job.useful.times)} of ${countText(job.useful.of)}` : "–"}</span>
              {job.key === "assistant" ? (
                <Link className="aiu-lk" href="/admin/settings/workflows">
                  Edit
                </Link>
              ) : (
                <Switch on={on} label={JOBS[job.key].name} disabled={pressed !== null} onChange={(next) => void turn(job, next)} />
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Meter({ label, meter, warns }: { label: string; meter: UsageMeter; warns?: boolean }) {
  const share = meter.limit ? (meter.used / meter.limit) * 100 : null;
  const color = share === null || share < 55 || !(warns || share >= 100) ? "var(--fnc)" : share >= 100 ? "var(--bad)" : "var(--warn)";
  return (
    <div className="aiu-mt" style={{ "--c": color } as CSSProperties}>
      <div>
        <span>{label}</span>
        <b>{meter.limit ? `${countText(meter.used)} of ${countText(meter.limit)}` : countText(meter.used)}</b>
      </div>
      {share !== null && (
        <s>
          <i style={{ inlineSize: `${share > 0 ? Math.min(100, Math.max(share, 1.5)) : 0}%` }} />
        </s>
      )}
    </div>
  );
}

function KeyPanel({ usage }: { usage: UsageKey }) {
  const known = usage.today.limit !== null || usage.minute.limit !== null || usage.minute_tokens.limit !== null;
  return (
    <Panel title={keyTitle(usage)} note={usage.used_up ? "waiting" : "now"} className="aiu-key">
      <Meter label="Requests today" meter={usage.today} warns />
      <Meter label="Requests this minute" meter={usage.minute} />
      <Meter label="Tokens this minute" meter={usage.minute_tokens} />
      <p>
        {usage.model}. The day starts again at {formatTime(usage.day_ends, { local: true })}.
        {usage.others.map((other) => (
          <span key={other.name}>
            {" "}
            {other.name} {other.name === "Quick jobs" ? "have" : "has"} {other.name === "Quick jobs" ? "their" : "its"} own limit: {countText(other.used)} of {countText(other.limit)} today.
          </span>
        ))}
      </p>
      <Link className="aiu-lk" href="/admin/settings/ai?tab=models#key-limits">
        {known ? `${providerName(usage.provider)} changed them? Update in Settings` : "Add your key’s limits in Settings"}
      </Link>
    </Panel>
  );
}

function Cost({ data }: { data: UsageReport }) {
  const { paid, key } = data;
  const free = key?.free ?? false;
  return (
    <Panel title={free ? "If you paid" : "What it cost"} className="aiu-cost">
      <div className="k-kv">
        <div>
          <span>{free ? `At ${providerName(key?.provider ?? "")}’s list price` : `Last ${data.range}`}</span>
          <b>{formatCost(paid.list_usd)}</b>
        </div>
        {!free && (
          <div>
            <span>This month</span>
            <b>{formatCost(paid.month_usd)}</b>
          </div>
        )}
        <div>
          <span>Your monthly cap</span>
          <b>{formatCost(paid.cap_cents / 100)}</b>
        </div>
      </div>
    </Panel>
  );
}

function DidNotWork({ data, openLog }: { data: UsageReport; openLog: (narrow: Partial<UsageView>) => void }) {
  return (
    <Panel title="Didn’t work" note={countText(data.failed.value)} className="aiu-bad">
      {data.failures.length === 0 ? (
        <p>{data.requests.value > 0 ? "Every request worked." : "Nothing was asked in this range."}</p>
      ) : (
        <div className="aiu-rows">
          {data.failures.map((failure) => (
            <button key={failure.outcome} type="button" aria-label={`${FAILURE_WORDS[failure.outcome]}, ${requestsText(failure.requests)}. Open them in the log`} onClick={() => openLog({ went: "badly" })}>
              <span>{FAILURE_WORDS[failure.outcome]}</span>
              <b>{countText(failure.requests)}</b>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

/** What the owner kept of what a model offered, over a month whatever the range: a week has too few decisions to judge by. */
function WorthIt() {
  const [rows, setRows] = useState<KeptRow[] | null>(null);
  const [days, setDays] = useState(30);
  useEffect(() => {
    adminOutcomes().then(
      (outcomes) => {
        setRows(keptRows(outcomes));
        setDays(outcomes.days);
      },
      () => setRows(null),
    );
  }, []);
  if (!rows) return null;
  return (
    <Panel title="Was it worth it" note={`${days} days`} className="aiu-kept">
      {rows.length === 0 ? (
        <p>Keep or turn down a suggestion and it is counted here.</p>
      ) : (
        <div className="k-kv">
          {rows.map((row) => (
            <div key={row.label} data-doubt={row.doubt ? "" : undefined}>
              <span>
                {row.label}
                {row.doubt && <small>{row.doubt}</small>}
              </span>
              <b>
                {countText(row.kept)} of {countText(row.decided)}
              </b>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
