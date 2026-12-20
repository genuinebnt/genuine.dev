"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import {
  compactNumber,
  durationText,
  fetchPostPerformance,
  type PostPerformance,
  type ReaderRange,
} from "../../../lib/admin/analytics";
import { topicColor } from "../../../lib/topic";
import { VisitorsChart } from "./charts";
import EmptyState from "../../ui/EmptyState";

const DEPTH_LABELS: Record<number, string> = {
  0: "Left at the top",
  25: "Reached a quarter",
  50: "Reached halfway",
  75: "Reached three quarters",
  100: "Read to the end",
};

function usePostPerformance(slug: string, range: ReaderRange, includeDemo: boolean) {
  const [data, setData] = useState<PostPerformance | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetchPostPerformance(slug, range, includeDemo)
      .then((next) => live && setData(next))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [slug, range, includeDemo]);
  return { data: data?.slug === slug ? data : null, failed };
}

function pointLabel(iso: string, bucket: PostPerformance["bucket"]): string {
  const at = new Date(iso);
  return bucket === "hour"
    ? at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** One post's drilldown: opens from a row of the Readers view's top content. */
export default function PostPerformancePanel({
  slug,
  range,
  onClose,
}: {
  slug: string;
  range: ReaderRange;
  onClose: () => void;
}) {
  const [includeDemo, setIncludeDemo] = useState(false);
  const { data, failed } = usePostPerformance(slug, range, includeDemo);
  const color = data?.topic ? topicColor(data.topic) : "var(--acc)";

  return (
    <section className="k-pn ax-post" style={{ "--c": color } as CSSProperties}>
      <h5 className="k-pnh">
        <span>{data ? data.title : "Post"}</span>
        <span className="ax-note">{range}</span>
      </h5>
      {failed && <EmptyState title="Couldn’t load this post" text="Try again in a moment." />}
      {!failed && !data && <p className="k-help" role="status">Loading…</p>}
      {data && (
        <>
          <div className="ax-post-actions">
            <Link className="k-btn" href={data.path}>
              Open post
            </Link>
            <button type="button" className="k-switch" role="switch" aria-checked={includeDemo} onClick={() => setIncludeDemo((on) => !on)}>
              <span className="k-track" />
              Include demo rows
            </button>
            <button type="button" className="k-btn" onClick={onClose}>
              Close
            </button>
          </div>
          {data.views === 0 ? (
            <EmptyState title="No views yet" text={`No one read this post in ${data.range}.`} />
          ) : (
            <PostFigures data={data} />
          )}
        </>
      )}
    </section>
  );
}

function PostFigures({ data }: { data: PostPerformance }) {
  const { median_seconds, estimate_seconds } = data.read_time;
  const deepest = Math.max(1, ...data.depth.map((step) => step.views));
  const topClass = Math.max(1, ...data.referrer_classes.map((r) => r.views));
  const topHost = Math.max(1, ...data.referrer_hosts.map((r) => r.views));
  return (
    <>
      <div className="ax-kpis ax-post-kpis">
        <div className="ax-kpi">
          <em>Readers</em>
          <strong>{compactNumber(data.readers)}</strong>
          <small>{data.views.toLocaleString()} views · daily-unique</small>
        </div>
        <div className="ax-kpi">
          <em>Read-through</em>
          <strong>{data.read_through === null ? "–" : `${data.read_through}%`}</strong>
          <small>of {data.measured.toLocaleString()} measured reached the end</small>
        </div>
        <div className="ax-kpi">
          <em>Median read</em>
          <strong>{median_seconds === null ? "–" : durationText(median_seconds)}</strong>
          <small>estimate {durationText(estimate_seconds)}</small>
        </div>
        <div className="ax-kpi">
          <em>Subscribers</em>
          <strong>{data.subscribers_first_day === null ? "–" : data.subscribers_first_day}</strong>
          <small>{data.subscribers_first_day === null ? "not live yet" : "in the 24h after publishing"}</small>
        </div>
        <div className="ax-kpi">
          <em>Reactions</em>
          <strong>{Object.values(data.reactions).reduce((sum, n) => sum + n, 0).toLocaleString()}</strong>
          <small>
            {data.reactions.like} liked · {data.reactions.useful} useful · {data.reactions.clear} clear · {data.reactions.thought} made me think
          </small>
        </div>
      </div>

      <h6 className="ax-post-sub">Readers per {data.bucket === "hour" ? "hour" : "day"}</h6>
      <VisitorsChart
        points={data.readers_over_time.map((step) => ({
          label: pointLabel(step.at, data.bucket),
          value: step.readers,
          previous: null,
          note: null,
        }))}
      />

      <div className="ax-grid ax-post-grid">
        <div>
          <h6 className="ax-post-sub">How far they read</h6>
          <div className="k-kv ax-kv">
            {data.depth.map((step) => (
              <div key={step.percent}>
                <span className="ax-bar" style={{ flex: 1, minWidth: 0 }}>
                  <i style={{ width: `${Math.round((step.views / deepest) * 100)}%`, background: "var(--c)" }} />
                  <small style={{ color: "var(--fg)" }}>{DEPTH_LABELS[step.percent]}</small>
                </span>
                <b>{step.views.toLocaleString()}</b>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h6 className="ax-post-sub">Where they came from</h6>
          <ReferrerBars rows={data.referrer_classes} top={topClass} />
          <ReferrerBars rows={data.referrer_hosts} top={topHost} />
          <p className="ax-note ax-post-floor">Sources under {data.min_referrer_visits} visits are hidden.</p>
        </div>
      </div>
    </>
  );
}

function ReferrerBars({ rows, top }: { rows: { label: string; views: number }[]; top: number }) {
  if (rows.length === 0) return null;
  return (
    <div className="k-kv ax-kv">
      {rows.map((row) => (
        <div key={row.label}>
          <span className="ax-bar" style={{ flex: 1, minWidth: 0 }}>
            <i style={{ width: `${Math.round((row.views / top) * 100)}%`, background: "color-mix(in oklab, var(--acc) 55%, transparent)" }} />
            <small style={{ color: "var(--fg)" }}>{row.label}</small>
          </span>
          <b>{row.views.toLocaleString()}</b>
        </div>
      ))}
    </div>
  );
}
