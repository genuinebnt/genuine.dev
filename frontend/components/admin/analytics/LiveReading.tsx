"use client";

import { useEffect, useRef, useState } from "react";
import CountUp from "../../ui/CountUp";
import { linePath, peak, type Readers } from "../../../lib/admin/analytics";
import {
  ageText,
  connectAnalyticsLive,
  countView,
  liveState,
  pushEntry,
  rollWindow,
  type Connection,
  type LiveEntry,
  type LiveFrame,
  type LiveState,
} from "../../../lib/admin/analyticsLive";
import { topicColor } from "../../../lib/topic";

const MINUTE_MS = 60_000;
const AGE_REFRESH_MS = 5_000;

export interface LiveReaders {
  state: LiveState;
  reading: Readers["reading_now"];
  perMinute: number[];
  feed: LiveEntry[];
  /** Views seen on the socket since `resetKey` last changed. */
  viewsSince: number;
}

/**
 * The live half of the Readers view. `initial` is what the last fetch knew, so the
 * panel is never empty while the socket connects; `resetKey` changes when that fetch
 * is replaced, which already includes the views counted here.
 */
export function useAnalyticsLive(initial: Readers["reading_now"], resetKey: unknown): LiveReaders {
  const [connection, setConnection] = useState<Connection>("connecting");
  const [reading, setReading] = useState(initial);
  const [perMinute, setPerMinute] = useState<number[]>([]);
  const [feed, setFeed] = useState<LiveEntry[]>([]);
  const [viewsSince, setViewsSince] = useState(0);
  const nextId = useRef(0);
  const snapshotAt = useRef(0);

  useEffect(() => setViewsSince(0), [resetKey]);

  // Set on mount, not during render, which must stay pure.
  useEffect(() => {
    snapshotAt.current = Date.now();
  }, []);

  useEffect(() => {
    const record = (kind: LiveEntry["kind"], text: string, note: string) =>
      setFeed((current) => pushEntry(current, { id: nextId.current++, at: Date.now(), kind, text, note }));
    const onFrame = (frame: LiveFrame) => {
      switch (frame.type) {
        case "snapshot":
          snapshotAt.current = Date.now();
          setReading(frame.reading);
          setPerMinute(frame.per_minute);
          break;
        case "view":
          setViewsSince((n) => n + 1);
          setPerMinute(countView);
          record("view", frame.title, [frame.country, frame.referrer].filter(Boolean).join(" · "));
          break;
        case "read":
          record("read", frame.title, frame.depth === 100 ? "read to the end" : `read ${frame.depth}%`);
          break;
        case "subscribed":
          record("subscribed", "New subscriber", "confirmed");
          break;
      }
    };
    return connectAnalyticsLive(onFrame, setConnection);
  }, []);

  // The window moves on every minute even in silence, so the line scrolls instead of freezing.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const elapsed = Math.floor((Date.now() - snapshotAt.current) / MINUTE_MS);
      if (elapsed > 0) {
        snapshotAt.current += elapsed * MINUTE_MS;
        setPerMinute((current) => rollWindow(current, elapsed));
      }
    }, AGE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  return { state: liveState(connection, reading, perMinute), reading, perMinute, feed, viewsSince };
}

const STATE_LABEL: Record<LiveState, string> = {
  connecting: "connecting",
  live: "live",
  idle: "idle",
  offline: "offline · retrying",
};

/** The right-rail panel: who is reading, the last half hour, and what just happened. */
export default function LiveReading({ live }: { live: LiveReaders }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => !document.hidden && setNow(Date.now()), AGE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  const total = live.reading.reduce((sum, page) => sum + page.readers, 0);
  const views = live.perMinute.reduce((sum, n) => sum + n, 0);
  return (
    <section className="k-pn">
      <h5 className="k-pnh">
        <span>
          Reading now · <CountUp value={total} />
        </span>
        <span className={`ax-live ${live.state}`} role="status">
          <i />
          {STATE_LABEL[live.state]}
        </span>
      </h5>
      {live.perMinute.length > 0 && (
        <div className="ax-pulse" aria-label={`${views} views in the last 30 minutes`}>
          <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
            <path d={linePath(live.perMinute, 100, 28, peak(live.perMinute))} />
          </svg>
          <small>
            <CountUp value={views} /> views · last 30 min
          </small>
        </div>
      )}
      {live.reading.length === 0 ? (
        <p className="ax-empty">{live.state === "offline" ? "Live feed is offline. Reconnecting." : "Nobody is reading right now."}</p>
      ) : (
        <div className="ax-log">
          {live.reading.map((page) => (
            <div key={page.path}>
              <em style={{ color: page.topic ? topicColor(page.topic) : "var(--dim)" }}>{page.readers}</em>
              <span>{page.title}</span>
              <small>{page.country ?? ""}</small>
            </div>
          ))}
        </div>
      )}
      {live.feed.length > 0 && (
        <div className="ax-log ax-feed" aria-live="off">
          {live.feed.map((entry) => (
            <div key={entry.id} className={entry.kind}>
              <em>{entry.kind === "view" ? "+1" : entry.kind === "read" ? "✓" : "★"}</em>
              <span data-tip={entry.note}>
                {entry.text}
                {entry.note && <small> · {entry.note}</small>}
              </span>
              <small>{ageText(now - entry.at)}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
