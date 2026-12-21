import { API } from "../api";
import { getToken } from "../auth/session";
import type { Readers } from "./analytics";

/** What the Analytics live socket sends: the current picture, or one thing that just happened. */
export type LiveFrame =
  | { type: "snapshot"; reading: Readers["reading_now"]; per_minute: number[] }
  | { type: "view"; title: string; path: string; country: string | null; referrer: string | null }
  | { type: "read"; title: string; path: string; depth: number }
  | { type: "subscribed" };

export type LiveEntry = { id: number; at: number; kind: "view" | "read" | "subscribed"; text: string; note: string };

/** `connecting` before the first frame, `live` while frames flow, `offline` while retrying. */
export type Connection = "connecting" | "live" | "offline";
/** What the panel shows: a connected socket with nobody around is `idle`, not broken. */
/** `off` is the owner's Settings choice: no socket is opened. */
export type LiveState = Connection | "idle" | "off";

export const MIN_RECONNECT_MS = 1_000;
export const MAX_RECONNECT_MS = 30_000;
export const FEED_LIMIT = 8;

/** Doubles up to the cap, so a server restart is retried quickly and an outage is not hammered. */
export function nextReconnectDelay(current: number): number {
  return Math.min(current * 2, MAX_RECONNECT_MS);
}

export function liveState(connection: Connection, reading: Readers["reading_now"], perMinute: number[]): LiveState {
  if (connection !== "live") return connection;
  const quiet = reading.length === 0 && perMinute.every((views) => views === 0);
  return quiet ? "idle" : "live";
}

/** The newest entry first, capped, so the feed never grows without bound. */
export function pushEntry(feed: LiveEntry[], entry: LiveEntry): LiveEntry[] {
  return [entry, ...feed].slice(0, FEED_LIMIT);
}

/** Adds one view to the current minute. */
export function countView(perMinute: number[]): number[] {
  if (perMinute.length === 0) return perMinute;
  const next = perMinute.slice();
  next[next.length - 1] += 1;
  return next;
}

/** Moves the window forward by whole minutes, so the line scrolls even when no frame arrives. */
export function rollWindow(perMinute: number[], minutes: number): number[] {
  if (minutes <= 0 || perMinute.length === 0) return perMinute;
  const shift = Math.min(minutes, perMinute.length);
  return [...perMinute.slice(shift), ...new Array<number>(shift).fill(0)];
}

export function ageText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 10) return "now";
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m`;
}

function socketUrl(token: string): string {
  return `${API.replace(/^http/, "ws")}/api/admin/analytics/live?token=${encodeURIComponent(token)}`;
}

/**
 * Keeps the live socket open with backoff reconnects, and closes it while the tab is
 * hidden so a background tab costs the server nothing. Returns the teardown.
 */
export function connectAnalyticsLive(onFrame: (frame: LiveFrame) => void, onConnection: (state: Connection) => void): () => void {
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let delay = MIN_RECONNECT_MS;
  let stopped = false;

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const closeSocket = () => {
    const current = socket;
    socket = null;
    if (current) {
      current.onclose = null;
      current.close();
    }
  };

  function open() {
    const token = getToken();
    if (stopped || document.hidden || !token) return;
    onConnection("connecting");
    const next = new WebSocket(socketUrl(token));
    socket = next;
    next.onmessage = (message) => {
      try {
        const frame = JSON.parse(String(message.data)) as LiveFrame;
        delay = MIN_RECONNECT_MS;
        onConnection("live");
        onFrame(frame);
      } catch {
        /* a malformed frame is skipped, the next one is fine */
      }
    };
    next.onclose = () => {
      socket = null;
      onConnection("offline");
      if (stopped || document.hidden) return;
      timer = setTimeout(open, delay);
      delay = nextReconnectDelay(delay);
    };
    next.onerror = () => next.close();
  }

  function onVisibility() {
    if (document.hidden) {
      clearTimer();
      closeSocket();
      return;
    }
    if (socket === null) {
      delay = MIN_RECONNECT_MS;
      open();
    }
  }

  document.addEventListener("visibilitychange", onVisibility);
  open();
  return () => {
    stopped = true;
    clearTimer();
    closeSocket();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
