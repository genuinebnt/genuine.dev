import { API } from "./api";

// Source is attributed to the landing view only: `document.referrer` doesn't change
// on client-side navigations, so counting it on every view would over-credit the
// entry referrer. After the first send, subsequent in-session views report no
// referrer (i.e. internal / direct).
let firstView = true;

export interface PageViewBeacon {
  path: string;
  readMs: number;
}

/** Fire-and-forget first-party page-view beacon. Never throws to the caller. */
export function sendPageView({ path, readMs }: PageViewBeacon) {
  if (typeof window === "undefined") return;
  const external =
    firstView && document.referrer && !document.referrer.startsWith(location.origin);
  const referrer = external ? document.referrer : "";
  firstView = false;

  const body = JSON.stringify({ path, referrer, read_ms: Math.max(0, Math.round(readMs)) });
  // `keepalive` lets the request outlive the page during unload. `fetch` rejects
  // asynchronously on network failure — a bare `try/catch` here only catches a
  // synchronous throw (e.g. a malformed URL), not that rejection, so the promise
  // needs its own `.catch`. Analytics is best-effort; a failed beacon must never
  // surface to the reader as an unhandled rejection.
  fetch(`${API}/api/analytics/collect`, {
    method: "POST",
    body,
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  }).catch(() => {});
}
