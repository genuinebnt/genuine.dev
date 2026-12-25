"use client";

import { useCopied } from "../../ui/useCopied";
import { areaProps } from "@/lib/fieldKinds";
import Link from "next/link";
import AskAiButton from "../../ai/AskAiButton";
import { useAiGate } from "../../../lib/ai/useAiGate";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import AnswerSlot from "../../ai/AnswerSlot";
import { useAssistantOn } from "../../../lib/agent/available";
import { openAssistant } from "../../../lib/agent/dock";
import { usePageContext } from "../../../hooks/usePageContext";
import { usePhone } from "../../../lib/phone";
import PullToRefresh from "../../ui/PullToRefresh";
import ScrollStrip from "../../ui/ScrollStrip";
import { DateTimeField } from "../../ui/DateTimeField";
import { currentHeatCell } from "../../../lib/admin/liveMotion";
import {
  READER_RANGES,
  WEEKDAY_LABELS,
  askAnalytics,
  changeText,
  compactNumber,
  fetchReaders,
  figuresInWords,
  heatLevel,
  rangeSince,
  pointsText,
  postSlug,
  slotText,
  topicLabel,
  zoneAbbreviation,
  type ReaderRange,
  type Readers,
  type ReadersQuery,
} from "../../../lib/admin/analytics";
import { topicColor } from "../../../lib/topic";
import { SITE_URL } from "../../../lib/site";
import { getPosts } from "../../../lib/api";
import { postPath } from "../../../lib/cmsPages";
import AnalyticsHead from "./AnalyticsHead";
import { CountBars, Kpi, RowSpark, VisitorsChart } from "./charts";
import { InsightLines } from "../InsightLines";
import { markedSteps } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import PostPerformancePanel from "./PostPerformancePanel";
import LiveReading, { useAnalyticsLive } from "./LiveReading";
import { readRuleSentence, readShareLabel, type AnalyticsRules } from "../../../lib/analyticsRules";
import { useAnalyticsRules } from "../../../lib/useAnalyticsRules";
import RollingNumber from "../../ui/RollingNumber";
import EmptyState from "../../ui/EmptyState";
import { formatDay, formatTime, twoDigits } from "../../../lib/dates";
import { FestivalLayer } from "../../FestivalLayer";
import { ColumnsWaiting } from "@/components/ui/Skeleton";

/** Reading now is the live part of the view; the rest barely moves in a minute. */
const REFRESH_MS = 30_000;
const fnc = { "--c": "var(--fnc)" } as CSSProperties;

function useReaders(range: ReaderRange, compare: boolean, topic: string | null) {
  const [data, setData] = useState<Readers | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);
  // Reading the figures again, for the pull to refresh: the effect below runs afresh and the returned promise settles with its first answer.
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    let live = true;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const load = () =>
      fetchReaders({ range, compare, topic, tz })
        .then((next) => {
          if (!live) return;
          setData(next);
          setFailed(false);
        })
        .catch(() => live && setFailed(true))
        .finally(() => waiting.current.splice(0).forEach((done) => done()));
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [range, compare, topic, reloads]);
  const reload = () =>
    new Promise<void>((done) => {
      waiting.current.push(done);
      setReloads((count) => count + 1);
    });
  return { data, failed, reload };
}

function dayLabel(iso: string, bucket: Readers["bucket"]): string {
  return bucket === "hour" ? formatTime(iso, { local: true }) : formatDay(iso, { local: true });
}

/** The Readers view of the Analytics board. */
export default function AnalyticsReaders() {
  const [range, setRange] = useState<ReaderRange>("30d");
  // "Since a date" is a window as long as the days back to it; the field stays open while that is the range.
  const [since, setSince] = useState<string | null>(null);
  const pickRange = (next: ReaderRange) => {
    setSince(null);
    setRange(next);
  };
  const pickSince = (date: string) => {
    setSince(date);
    const window = date ? rangeSince(date, new Date()) : null;
    if (window) setRange(window);
  };
  const [compare, setCompare] = useState(true);
  const [topic, setTopic] = useState<string | null>(null);
  const { data, failed, reload } = useReaders(range, compare, topic);
  const shown = `${since ? `since ${since}` : `last ${range}`}${topic ? ` · ${topic}` : ""}`;
  usePageContext({
    id: "analytics",
    label: `Readers, ${shown}`,
    tip: "The range, topic and figures on this page",
    text: `The Readers page shows the ${shown}${compare ? ", compared with the period before" : ""}.${data ? ` Its figures: ${figuresInWords(data)}.` : ""}`,
    outside: false,
  });
  const [openPost, setOpenPost] = useState<string | null>(null);
  const rules = useAnalyticsRules();
  const live = useAnalyticsLive(data?.reading_now ?? [], data, rules.live_view);
  const insights = useAgentInsights("analytics");
  // On a phone the figures come first: the topics are one row of chips, and the question follows the chart it is about.
  const phone = usePhone();
  const ask = <AskAnalytics query={{ range, compare, topic, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }} />;

  return (
    <PullToRefresh onRefresh={reload}>
      <div className="ly-page">
        <AnalyticsHead view="readers" />
        {failed && !data && <EmptyState failed title="Couldn’t load the figures" text="Retrying every 30 seconds." />}
        {!data && !failed && <ColumnsWaiting of="the figures" right />}
        {data && !data.has_views && <BeforeTraffic data={data} />}
        {data?.has_views && (
          <div className="ly-lay">
            <aside className="ly-lp" data-panel="left">
              <section className="ly-pn ax-range">
                <h5 className="ly-pnh">
                  <span>Range</span>
                </h5>
                <div className="k-seg mono ax-seg">
                  {READER_RANGES.map((r) => (
                    <button key={r} type="button" className={since === null && r === range ? "on" : ""} style={fnc} onClick={() => pickRange(r)}>
                      {r}
                    </button>
                  ))}
                  <button type="button" className={since !== null ? "on" : ""} style={fnc} aria-expanded={since !== null} onClick={() => (since === null ? pickSince("") : pickRange("30d"))}>
                    Since
                  </button>
                </div>
                {since !== null && <DateTimeField dateOnly clearable ariaLabel="Since" example="10 dec" looking="back" value={since} onChange={pickSince} />}
                <button type="button" className="k-switch" role="switch" aria-checked={compare} onClick={() => setCompare((c) => !c)}>
                  <span className="k-track" />
                  Compare with previous
                </button>
              </section>
              {phone ? (
                <ScrollStrip label="Topic" selected={topic}>
                  <button className={`k-chip${topic === null ? " on" : ""}`} type="button" aria-pressed={topic === null} style={{ "--c": "var(--fg)" } as CSSProperties} onClick={() => setTopic(null)}>
                    All topics <span>{compactNumber(data.all_views)}</span>
                  </button>
                  {data.topics.map((t) => (
                    <button key={t.key} className={`k-chip${topic === t.key ? " on" : ""}`} type="button" aria-pressed={topic === t.key} style={{ "--c": topicColor(t.key) } as CSSProperties} onClick={() => setTopic(t.key)}>
                      <i className="k-dot" />
                      {topicLabel(t.key)} <span>{compactNumber(t.views)}</span>
                    </button>
                  ))}
                </ScrollStrip>
              ) : (
                <section className="ly-pn">
                  <h5 className="ly-pnh">
                    <span>Topic</span>
                  </h5>
                  <div style={{ display: "grid", gap: 1 }}>
                    <button
                      className={`k-frow${topic === null ? " on" : ""}`}
                      type="button"
                      style={{ "--c": "var(--fg)" } as CSSProperties}
                      onClick={() => setTopic(null)}
                    >
                      <span>
                        <i className="k-dot" />
                        All topics
                      </span>
                      <span>{compactNumber(data.all_views)}</span>
                    </button>
                    {data.topics.map((t) => (
                      <button
                        key={t.key}
                        className={`k-frow${topic === t.key ? " on" : ""}`}
                        type="button"
                        style={{ "--c": topicColor(t.key) } as CSSProperties}
                        onClick={() => setTopic(t.key)}
                      >
                        <span>
                          <i className="k-dot" />
                          {topicLabel(t.key)}
                        </span>
                        <span>{compactNumber(t.views)}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {!phone && ask}
              <FestivalLayer />
            </aside>

            <div className="ly-cp" data-panel-main>
              <ReaderKpis data={data} liveViews={live.viewsSince} rules={rules} />
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Visitors per {data.bucket === "hour" ? "hour" : "day"}</span>
                  <span className="ax-leg">
                    <i style={{ background: "var(--acc)" }} />
                    this period
                    {data.compare && (
                      <>
                        <i style={{ background: "var(--dim)" }} />
                        previous
                      </>
                    )}
                  </span>
                </h5>
                <InsightLines insights={insights} />
                <VisitorsChart
                  key={`${data.range}-${data.compare}`}
                  marks={insights.state.mode === "agent" ? markedSteps(insights.state.data.insights, data.visitors.map((v) => v.at)) : []}
                  points={data.visitors.map((v) => ({
                    label: dayLabel(v.at, data.bucket),
                    value: v.visitors,
                    previous: v.previous,
                    note: v.top_title,
                  }))}
                />
                <Axis labels={axisLabels(data)} />
              </section>
              {phone && ask}
              {openPost && <PostPerformancePanel slug={openPost} range={range} onClose={() => setOpenPost(null)} />}
              <TopContent data={data} onOpenPost={setOpenPost} readLabel={readShareLabel(rules)} />
              <div className="ax-grid">
                <Referrers data={data} />
                <DepthFunnel depth={data.depth} />
              </div>
              <ReadingHours hours={data.hours} viewsSince={live.viewsSince} />
            </div>

            <aside className="ly-rp" data-panel="right">
              <LiveReading live={live} />
              <Newsletter newsletter={data.newsletter} />
              <section className="ly-pn">
                <h5 className="ly-pnh">
                  <span>Reactions and comments</span>
                </h5>
                <div className="ly-kv ax-kv">
                  <div>
                    <span>Likes · {data.range}</span>
                    <b>{data.engagement.reactions.like.toLocaleString()}</b>
                  </div>
                  <div>
                    <span>Useful · {data.range}</span>
                    <b>{data.engagement.reactions.useful.toLocaleString()}</b>
                  </div>
                  <div>
                    <span>Clear · {data.range}</span>
                    <b>{data.engagement.reactions.clear.toLocaleString()}</b>
                  </div>
                  <div>
                    <span>Made me think · {data.range}</span>
                    <b>{data.engagement.reactions.thought.toLocaleString()}</b>
                  </div>
                  <div>
                    <span>Comments · {data.range}</span>
                    <b>{data.engagement.comments.toLocaleString()}</b>
                  </div>
                </div>
              </section>
              <FestivalLayer />
            </aside>
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}

function axisLabels(data: Readers): string[] {
  const points = data.visitors;
  if (points.length === 0) return [];
  const middle = points[Math.floor(points.length / 2)];
  return [points[0], middle, points[points.length - 1]].map((p) => dayLabel(p.at, data.bucket));
}

function Axis({ labels }: { labels: string[] }) {
  return (
    <div className="k-axis">
      {labels.map((label, i) => (
        <span key={i}>{label}</span>
      ))}
    </div>
  );
}

function ReaderKpis({ data, liveViews, rules }: { data: Readers; liveViews: number; rules: AnalyticsRules }) {
  const { visitors, views, read_to_end, subscribers, subscribers_this_week } = data.kpis;
  return (
    <div className="ax-kpis">
      <Kpi
        label="Visitors"
        value={<RollingNumber value={visitors.value} format={compactNumber} />}
        spark={visitors.spark}
        color="var(--acc)"
        note={changeText(visitors.value, visitors.previous) ?? `in ${data.range}`}
      />
      <Kpi
        label="Page views"
        value={<RollingNumber value={views.value + liveViews} format={compactNumber} />}
        spark={views.spark}
        color="var(--fnc)"
        note={changeText(views.value, views.previous)?.replace(" vs previous", "") ?? `in ${data.range}`}
      />
      <Kpi
        label={readShareLabel(rules)}
        value={read_to_end.value === null ? "–" : <RollingNumber value={read_to_end.value} format={(n) => `${Math.round(n)}%`} />}
        spark={read_to_end.spark}
        color="var(--grn)"
        note={read_to_end.value === null ? "needs a few reads" : (pointsText(read_to_end.value, read_to_end.previous) ?? readRuleSentence(rules))}
      />
      <Kpi
        label="Subscribers"
        value={<RollingNumber value={subscribers.value} format={(n) => Math.round(n).toLocaleString()} />}
        spark={subscribers.spark}
        color="var(--vio)"
        note={`+${subscribers_this_week} in ${data.range}`}
      />
    </div>
  );
}

function TopContent({ data, onOpenPost, readLabel }: { data: Readers; onOpenPost: (slug: string) => void; readLabel: string }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Top content</span>
        <span className="ax-note">views · {readLabel.toLowerCase()} · {data.range}</span>
      </h5>
      {data.top_content.length === 0 ? (
        <EmptyState title="No views" query="views GROUP BY path" text="Nothing was read in this range." />
      ) : (
        <div className="ax-tbl" role="table" aria-label="Top content">
          <div className="ax-tr th top" role="row">
            <span>Page</span>
            <span>Views</span>
            <span>{readLabel}</span>
            <span>Trend</span>
          </div>
          {data.top_content.map((row) => {
            const color = row.topic ? topicColor(row.topic) : "var(--dim)";
            const slug = postSlug(row.path);
            const cells = (
              <>
                <b>
                  <span className="k-tp" style={{ "--c": color } as CSSProperties} />
                  {row.title}
                </b>
                <span className="ax-mono">{row.views.toLocaleString()}</span>
                <span className="ax-bar">
                  <i style={{ width: `${row.read_to_end ?? 0}%`, background: color }} />
                  <small>{row.read_to_end === null ? "–" : `${row.read_to_end}%`}</small>
                </span>
                <RowSpark values={row.trend} color={color} />
              </>
            );
            return slug ? (
              <button key={row.path} type="button" className="ax-tr top" role="row" onClick={() => onOpenPost(slug)}>
                {cells}
              </button>
            ) : (
              <Link key={row.path} className="ax-tr top" role="row" href={row.path}>
                {cells}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Referrers({ data }: { data: Readers }) {
  const top = data.referrers[0]?.views ?? 0;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Where readers come from</span>
        <span className="ax-note">{data.range}</span>
      </h5>
      {data.referrers.length === 0 ? (
        <EmptyState title="No views" query="views GROUP BY referrer" text="Nothing was read in this range." />
      ) : (
        <CountBars rows={data.referrers} top={top} />
      )}
    </section>
  );
}

function DepthFunnel({ depth }: { depth: Readers["depth"] }) {
  const rows: [string, number | null, string][] = [
    ["Past the intro", depth.past_intro, "var(--fnc)"],
    ["Halfway", depth.halfway, "var(--fnc)"],
    ["Three quarters", depth.three_quarters, "var(--fnc)"],
    ["The end", depth.end, "var(--grn)"],
  ];
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>How far people read</span>
        <span className="ax-note">{depth.measured.toLocaleString()} measured</span>
      </h5>
      {depth.measured === 0 ? (
        <EmptyState title="No read depth yet" query="read_depth" text="Read depth is measured from the next visit on." />
      ) : (
        <div className="an-funnel">
          <div>
            <span>Opened</span>
            <u style={{ "--w": "100%", "--c": "var(--fnc)" } as CSSProperties} />
            <b>{depth.opened.toLocaleString()}</b>
          </div>
          {rows.map(([label, share, color]) => (
            <div key={label}>
              <span>{label}</span>
              <u style={{ "--w": `${share ?? 0}%`, "--c": color } as CSSProperties} />
              <b>{share ?? 0}%</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * The grid of when people read: this hour is outlined, and a view arriving brightens its cell (M243). A mouse reads a cell in its
 * tooltip; a finger, by a tap or a sideways drag, in the panel's header, since it covers the cell.
 */
function ReadingHours({ hours, viewsSince }: { hours: Readers["hours"]; viewsSince: number }) {
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const here = currentHeatCell(clock);
  const busiest = useMemo(() => Math.max(0, ...hours.grid.flat()), [hours.grid]);
  const zone = useMemo(() => {
    const name = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zoneAbbreviation(name, new Date());
  }, []);
  const [picked, setPicked] = useState<{ day: number; hour: number } | null>(null);
  const read = (day: number, hour: number) => `${WEEKDAY_LABELS[day]} ${twoDigits(hour)}:00 · ${hours.grid[day][hour]} views`;

  function pick(event: PointerEvent) {
    if (event.pointerType === "mouse") return;
    // A finger keeps the cell it started on as its target, so the one under it now is looked up.
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-hour]");
    if (cell) setPicked({ day: Number(cell.dataset.day), hour: Number(cell.dataset.hour) });
  }

  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>When people read</span>
        <span className="ax-note">
          {picked ? read(picked.day, picked.hour) : `${zone}${hours.best ? ` · best slot ${slotText(hours.best)}` : ""}`}
        </span>
      </h5>
      <div className="an-heat-rows" onPointerDown={pick} onPointerMove={pick}>
        {hours.grid.map((row, day) => (
          <div key={day} className="an-heat">
            <span>{WEEKDAY_LABELS[day]}</span>
            {row.map((views, hour) => (
              <i
                key={day === here.day && hour === here.hour ? `now-${viewsSince}` : hour}
                className={day === here.day && hour === here.hour ? (viewsSince > 0 ? "now hit" : "now") : undefined}
                style={{ "--o": heatLevel(views, busiest) } as CSSProperties}
                data-day={day}
                data-hour={hour}
                data-picked={picked?.day === day && picked.hour === hour ? "" : undefined}
                data-tip={read(day, hour)}
              />
            ))}
          </div>
        ))}
        <div className="an-heat">
          <span />
          {["00", "06", "12", "18"].map((h) => (
            <span key={h} style={{ gridColumn: "span 6" }}>
              {h}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Newsletter({ newsletter }: { newsletter: Readers["newsletter"] }) {
  const issue = newsletter.last_issue;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Newsletter</span>
        <span className="ax-note">{newsletter.confirmed.toLocaleString()} readers</span>
      </h5>
      <div className="ly-kv ax-kv">
        {issue ? (
          <>
            <div>
              <span>
                Last issue · {formatDay(issue.queued_at, { local: true })}
              </span>
              <b>{issue.recipients.toLocaleString()} emailed</b>
            </div>
            <div>
              <span>Delivered</span>
              <b>
                {issue.delivered.toLocaleString()} of {issue.recipients.toLocaleString()}
              </b>
            </div>
          </>
        ) : (
          <div>
            <span>Last issue</span>
            <b>none sent yet</b>
          </div>
        )}
        <div>
          <span>Waiting to confirm</span>
          <b>{newsletter.pending.toLocaleString()}</b>
        </div>
      </div>
    </section>
  );
}

const EXPLAIN_TREND = "What changed most in this period compared with the one before, and what likely explains it?";
const SAMPLE_QUESTION = "Which posts do readers finish but never share?";

/** A question about these figures, answered by the AI from the same data. */
function AskAnalytics({ query }: { query: ReadersQuery }) {
  const gate = useAiGate("analytics");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ text: string; thread: string | null } | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState("");
  const assistantOn = useAssistantOn();
  const slotId = useId();

  async function ask(text = question.trim() || SAMPLE_QUESTION) {
    setAsked(text);
    setAsking(true);
    setError(null);
    try {
      const reply = await askAnalytics(text, query);
      setAnswer({ text: reply.answer, thread: reply.thread ?? null });
    } catch {
      setError("The AI couldn't answer. Check the provider in Settings → AI.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <section className="k-ai-card">
      <div className="h">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        Ask your analytics
      </div>
      <textarea {...areaProps("chat")}
        className="ax-ask"
        aria-label="Question about your analytics"
        placeholder={`"${SAMPLE_QUESTION}"`}
        value={question}
        maxLength={500}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (gate.ready) void ask();
          }
        }}
      />
      <AnswerSlot
        id={slotId}
        about="Ask your analytics"
        question={asked}
        answer={asking ? { phase: "waiting", label: "Answer" } : answer ? { phase: "done", label: "Answer", text: answer.text } : { phase: "idle" }}
        links="anywhere"
        tone="vio"
        follow={ask}
        stop={() => undefined}
        clear={() => setAnswer(null)}
        openWith={assistantOn && answer?.thread ? () => openAssistant({ thread: answer.thread as string }) : undefined}
      />
      {error && <EmptyState title="Something went wrong" text={error} />}
      <div className="k-ai-acts">
        <button className="go" type="button" onClick={() => void ask()} disabled={asking || !gate.ready} data-tip={gate.reason ?? gate.budget ?? undefined}>
          Ask
        </button>
        <AskAiButton feature="analytics" kind="ghost" busy={asking} onAsk={() => void ask(EXPLAIN_TREND)}>
          Explain the trend
        </AskAiButton>
        {gate.reason && <span className="k-help">{gate.reason}</span>}
      </div>
    </section>
  );
}

/** The Empty board's analytics cell: a site nobody has visited yet. */
function BeforeTraffic({ data }: { data: Readers }) {
  const { copy, said } = useCopied();
  async function copyLatestPost() {
    const [latest] = await getPosts();
    const url = latest ? `${SITE_URL}${postPath(latest.slug)}` : `${SITE_URL}/writing`;
    await copy(url);
  }
  return (
    <div className="ly-cp" data-panel-main>
      <div className="ax-kpis" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="ax-kpi">
          <em>Visitors</em>
          <strong>0</strong>
          <small>waiting for the first reader</small>
        </div>
        <div className="ax-kpi">
          <em>Read to end</em>
          <strong>–</strong>
          <small>needs a few reads</small>
        </div>
        <div className="ax-kpi">
          <em>Subscribers</em>
          <strong>{data.newsletter.confirmed}</strong>
          <small>form is live</small>
        </div>
      </div>
      <EmptyState
        title="Charts appear after the first visits"
        query="visits"
        text="Readers are counted without cookies. Share your first post to get going."
        action={
          <button className="k-btn xs" type="button" onClick={() => void copyLatestPost()}>
            {said("Copy post link", { done: "Link copied" })}
          </button>
        }
      />
    </div>
  );
}
