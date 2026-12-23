"use client";

import { useEffect, useRef, useState } from "react";
import RollingNumber from "../../ui/RollingNumber";
import { useFlip, useHeldWhileHovered } from "./liveHooks";
import { motionIsReduced } from "../../../lib/motion";
import { isBusy } from "../../../lib/admin/liveMotion";
import { peak, type Readers } from "../../../lib/admin/analytics";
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
import EmptyState from "../../ui/EmptyState";

const MINUTE_MS = 60_000;
const AGE_REFRESH_MS = 5_000;

export interface LiveReaders {
  state: LiveState;
  reading: Readers["reading_now"];
  perMinute: number[];
  feed: LiveEntry[];
  /** Views seen on the socket since `resetKey` last changed. */
  viewsSince: number;
  /** One more for every message the socket delivers: the live dot beats once for each (M241). */
  beat: number;
  /** When the last view, read or subscription arrived, for "busy" against "quiet". */
  lastEventAt: number | null;
  /** One more each time the window moves on a minute, which slides the bars (M237). */
  rolls: number;
}

/**
 * The live half of the Readers view. `initial` is what the last fetch knew, so the
 * panel is never empty while the socket connects; `resetKey` changes when that fetch
 * is replaced, which already includes the views counted here.
 */
export function useAnalyticsLive(initial: Readers["reading_now"], resetKey: unknown, enabled = true): LiveReaders {
  const [connection, setConnection] = useState<Connection>("connecting");
  const [reading, setReading] = useState(initial);
  const [perMinute, setPerMinute] = useState<number[]>([]);
  const [feed, setFeed] = useState<LiveEntry[]>([]);
  const [viewsSince, setViewsSince] = useState(0);
  const [beat, setBeat] = useState(0);
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);
  const [rolls, setRolls] = useState(0);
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
      setBeat((n) => n + 1);
      if (frame.type !== "snapshot") setLastEventAt(Date.now());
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
    if (!enabled) return;
    return connectAnalyticsLive(onFrame, setConnection);
  }, [enabled]);

  // The window moves on every minute even in silence, so the line scrolls instead of freezing.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const elapsed = Math.floor((Date.now() - snapshotAt.current) / MINUTE_MS);
      if (elapsed > 0) {
        snapshotAt.current += elapsed * MINUTE_MS;
        setPerMinute((current) => rollWindow(current, elapsed));
        setRolls((n) => n + 1);
      }
    }, AGE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  return { state: enabled ? liveState(connection, reading, perMinute) : "off", reading, perMinute, feed, viewsSince, beat, lastEventAt, rolls };
}

/** What the dot says, as board 27 words it; "busy" is a live socket that delivered something in the last minute. */
function stateLabel(state: LiveState, busy: boolean): string {
  switch (state) {
    case "off":
      return "Live view off";
    case "connecting":
      return "Connecting…";
    case "offline":
      return "Reconnecting…";
    case "live":
      return busy ? "Live · busy" : "Live · quiet";
    case "idle":
      return "Live · quiet";
  }
}

function emptyTitle(state: LiveState): string {
  if (state === "off") return "Live view is off";
  return state === "offline" ? "Live feed is offline" : "Nobody is reading right now";
}

function emptyText(state: LiveState): string {
  if (state === "off") return "Switch it on in Settings → Analytics to see readers as they arrive.";
  return state === "offline" ? "Reconnecting." : "Pages being read appear here the moment a reader opens one.";
}

/** The last half hour of views as bars: each new minute slides in from the right and the window moves left (M237). */
function MinuteBars({ perMinute, rolls, label }: { perMinute: number[]; rolls: number; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const seen = useRef(rolls);
  useEffect(() => {
    if (seen.current === rolls) return;
    seen.current = rolls;
    const element = track.current;
    if (!element || motionIsReduced()) return;
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    element.animate([{ transform: `translateX(${100 / perMinute.length}%)` }, { transform: "none" }], { duration: 500, easing: ease });
    element.lastElementChild?.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 400, easing: ease });
  }, [rolls, perMinute.length]);
  const top = Math.max(1, peak(perMinute));
  return (
    <div className="ax-pbars" ref={track} role="img" aria-label={label}>
      {perMinute.map((views, i) => (
        <i key={i} style={{ height: `${Math.max(4, (views / top) * 100)}%` }} />
      ))}
    </div>
  );
}

/** A page's reader count; it pulses once whenever the count changes (M240). */
function ReaderCount({ readers, color }: { readers: number; color: string }) {
  const [state, setState] = useState({ readers, changes: 0 });
  if (state.readers !== readers) setState({ readers, changes: state.changes + 1 });
  return (
    <em key={state.changes} className={state.changes > 0 ? "bump" : undefined} style={{ color }}>
      {readers}
    </em>
  );
}

/** The right-rail panel: who is reading, the last half hour, and what just happened. */
export default function LiveReading({ live }: { live: LiveReaders }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => !document.hidden && setNow(Date.now()), AGE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  // Rows and entries under the pointer wait until it leaves, so a click never lands on something that moved (M245).
  const pages = useHeldWhileHovered(live.reading);
  const entries = useHeldWhileHovered(live.feed);
  const pagesRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  useFlip(pagesRef, pages.shown.map((page) => page.path).join("|"));
  useFlip(feedRef, entries.shown.map((entry) => entry.id).join("|"));
  const total = live.reading.reduce((sum, page) => sum + page.readers, 0);
  const views = live.perMinute.reduce((sum, n) => sum + n, 0);
  const label = stateLabel(live.state, isBusy(live.lastEventAt, now));
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>
          Reading now · <RollingNumber value={total} />
        </span>
        <span className={`ax-live ${live.state}`} role="status">
          <i key={live.beat} className={live.beat > 0 && live.state === "live" ? "beat" : undefined} />
          {label}
        </span>
      </h5>
      {live.perMinute.length > 0 && (
        <div className="ax-pulse">
          <MinuteBars perMinute={live.perMinute} rolls={live.rolls} label={`${views} views in the last 30 minutes`} />
          <small>
            <RollingNumber value={views} /> views · last 30 min
          </small>
        </div>
      )}
      {live.reading.length === 0 ? (
        <EmptyState title={emptyTitle(live.state)} text={emptyText(live.state)} />
      ) : (
        <div className="ax-log" ref={pagesRef} {...pages.handlers}>
          {pages.shown.map((page) => (
            <div key={page.path} data-flip={page.path}>
              <ReaderCount readers={page.readers} color={page.topic ? topicColor(page.topic) : "var(--dim)"} />
              <span>{page.title}</span>
              <small>{page.country ?? ""}</small>
            </div>
          ))}
        </div>
      )}
      {live.feed.length > 0 && (
        <div className="ax-log ax-feed" aria-live="off" ref={feedRef} {...entries.handlers}>
          {entries.shown.map((entry) => (
            <div key={entry.id} className={entry.kind} data-flip={String(entry.id)}>
              <em>
                {entry.kind === "view" ? (
                  "+1"
                ) : entry.kind === "read" ? (
                  <svg className="ax-tick" viewBox="0 0 12 12" width="12" height="12" fill="none" aria-label="finished">
                    <path d="M2 6.5 5 9.5 10 3" />
                  </svg>
                ) : (
                  "★"
                )}
              </em>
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
