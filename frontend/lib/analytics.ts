import { API } from "./api";
import type { Measured } from "./speed/visit";

// Source is attributed to the landing view only: `document.referrer` doesn't change
// on client-side navigations, so counting it on every view would over-credit the
// entry referrer. Later views in the same visit report no referrer (direct).
let firstView = true;

/** The deepest quarter of the page a reader passed (0, 25, 50, 75 or 100), from 0–100
 *  progress. The last couple of percent count as the end: a footer often can't be
 *  scrolled fully into view. */
export function depthBucket(progress: number): 0 | 25 | 50 | 75 | 100 {
  if (progress >= 98) return 100;
  if (progress >= 75) return 75;
  if (progress >= 50) return 50;
  if (progress >= 25) return 25;
  return 0;
}

function send(body: object, credentials?: RequestCredentials) {
  // `keepalive` lets the closing report outlive the page. The rejection is caught:
  // analytics is best-effort and must never surface to the reader.
  fetch(`${API}/api/analytics/collect`, {
    method: "POST",
    body: JSON.stringify(body),
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    credentials,
  }).catch(() => {});
}

/** Reports a view as it opens and returns its id, for `closePageView`. */
export function openPageView(path: string): string {
  const external = firstView && document.referrer && !document.referrer.startsWith(location.origin);
  firstView = false;
  const viewId = crypto.randomUUID();
  send({ event: "open", view_id: viewId, path, referrer: external ? document.referrer : "" });
  return viewId;
}

/** The paragraph the reader went back to most, by its place in the article and the heading it sits under. */
export type Reread = { paragraph: number; section: string | null };

/** Reports how long the view lasted, how far it was read and, if they went back, to which paragraph. */
export function closePageView(viewId: string, readMs: number, progress: number, reread: Reread | null = null) {
  send({
    event: "close",
    view_id: viewId,
    read_ms: Math.max(0, Math.round(readMs)),
    depth: depthBucket(progress),
    ...(reread ? { reread_para: reread.paragraph, reread_section: reread.section } : {}),
  });
}

/** How fast a page was for the person who opened it, as `POST /api/analytics/collect` takes it. */
export interface SpeedReport extends Measured {
  path: string;
  first: boolean;
  trip_ms: number | null;
  press_ms: number | null;
  frames_kept: number | null;
  shift: number;
}

/** Reports it once the page is left. The sign-in goes along: the owner's own visits are counted apart from the readers'. */
export const reportSpeed = (report: SpeedReport) => send({ event: "speed", ...report }, "include");
