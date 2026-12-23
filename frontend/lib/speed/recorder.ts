import { reportSpeed } from "../analytics";
import { NOTHING_TOOK, serverTime, wasKept, type ServerTime, type Span } from "./timing";
import { measure, tripTime, type Measured, type Request } from "./visit";

/**
 * Times each opened page for the person who opened it: from the press, or from arriving, until it is drawn and answers. The browser
 * keeps the times by itself; this reads them once the page is ready, and sends one small report when the page is left.
 */

/** A page still not ready by then was left in the background, or never will be. */
const GIVE_UP_MS = 60_000;
/** A page can go on loading right after it looked ready: a list that asks for its rows on arriving. */
const STAYS_READY_MS = 300;
/** A press this long before a page opened did not open it. */
const PRESS_OPENS_WITHIN_MS = 10_000;
const LOADING = '[aria-busy="true"], .k-sk-live';

/** `page` is the address of a page asked for in the background. `reports` are the site's own notes: they hold no page up, but they
 *  tell the distance. */
type SeenRequest = Request & { page: string | null; reports: boolean };

/** What the browser has said so far, in times since the tab was opened. Emptied when a visit begins. */
interface Seen {
  requests: SeenRequest[];
  scripts: Span[];
  presses: Span[];
  shifts: { at: number; value: number }[];
  largestPaint: number;
}
const nothingSeen = (): Seen => ({ requests: [], scripts: [], presses: [], shifts: [], largestPaint: 0 });

interface Open {
  path: string;
  first: boolean;
  start: number;
  /** Set once it could be used. */
  measured: Measured | null;
}

let seen = nothingSeen();
let open: Open | null = null;
let stopWaiting: (() => void) | null = null;
let lastPress = -Infinity;
let made: { path: string; at: number; took: ServerTime } | null = null;
const scrolling = { frames: 0, kept: 0 };

/** The page says what it took to make, which the browser cannot know of a page that streams. */
export function notePageTook(path: string, at: number, took: ServerTime) {
  made = { path, at, took };
}
/** What the server took for the page asked for at `sent`: nothing, when that one was made for someone before and kept. */
const tookFor = (path: string, sent: number) =>
  made?.path !== path ? null : wasKept(made.at, performance.timeOrigin + sent) ? NOTHING_TOOK : made.took;

const isReport = (path: string) => /^\/api\/(analytics|errors|csp-report|status$)/.test(path);

function requestOf(entry: PerformanceResourceTiming): SeenRequest {
  const url = new URL(entry.name, location.href);
  const isPage = url.searchParams.has("_rsc");
  return {
    page: isPage ? url.pathname : null,
    kind: isPage ? "page" : url.pathname.startsWith("/api/") ? "asked" : "files",
    start: entry.startTime,
    // Another site's file says when it began and ended, and nothing else.
    sent: entry.requestStart || entry.startTime,
    answered: entry.responseStart || entry.responseEnd,
    end: entry.responseEnd,
    took: serverTime(entry.serverTiming ?? []),
    reports: isReport(url.pathname),
  };
}

type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean };
type LongFrame = PerformanceEntry & { scripts: PerformanceEntry[] };

const LISTENERS: [type: string, hear: (entry: PerformanceEntry) => void, options?: object][] = [
  ["resource", (entry) => seen.requests.push(requestOf(entry as PerformanceResourceTiming))],
  ["largest-contentful-paint", (entry) => (seen.largestPaint = entry.startTime)],
  ["layout-shift", (entry) => {
    const { startTime, value, hadRecentInput } = entry as Shift;
    if (!hadRecentInput) seen.shifts.push({ at: startTime, value });
  }],
  ["event", (entry) => {
    if ((entry as PerformanceEventTiming).interactionId) seen.presses.push(spanOf(entry));
  }, { durationThreshold: 16 }],
];

const spanOf = ({ startTime, duration }: PerformanceEntry): Span => ({ start: startTime, end: startTime + duration });

function listen() {
  const supported = PerformanceObserver.supportedEntryTypes;
  // The newer kind names the scripts of a slow frame; the older one only says that something ran long.
  const scripts: typeof LISTENERS = supported.includes("long-animation-frame")
    ? [["long-animation-frame", (entry) => seen.scripts.push(...(entry as LongFrame).scripts.map(spanOf))]]
    : [["longtask", (entry) => seen.scripts.push(spanOf(entry))]];
  for (const [type, hear, options] of [...LISTENERS, ...scripts]) {
    if (supported.includes(type)) new PerformanceObserver((list) => list.getEntries().forEach(hear)).observe({ type, buffered: true, ...options });
  }
  const pressed = (event: Event) => (lastPress = event.timeStamp);
  addEventListener("click", pressed, { capture: true, passive: true });
  addEventListener("popstate", pressed, { capture: true });
  addEventListener("keydown", (event) => event.key === "Enter" && pressed(event), { capture: true, passive: true });
  addEventListener("scroll", countFrames, { capture: true, passive: true });
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
}

/** Counts the frames drawn while something scrolls, against how many the screen could show. */
let framesUntil = 0;
function countFrames({ timeStamp }: Event) {
  const isCounting = framesUntil > timeStamp;
  framesUntil = timeStamp + 150;
  if (isCounting) return;
  const gaps: number[] = [];
  let last = 0;
  const frame = (now: number) => {
    if (last) gaps.push(now - last);
    last = now;
    if (now < framesUntil) requestAnimationFrame(frame);
    else if (gaps.length >= 10) {
      const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
      scrolling.kept += gaps.length;
      scrolling.frames += gaps.reduce((sum, gap) => sum + Math.max(1, Math.round(gap / usual)), 0);
    }
  };
  requestAnimationFrame(frame);
}

/** Calls `ready` with the moment the page showed all it was loading, once it has stayed so. */
function whenReady(ready: (at: number) => void): () => void {
  const main = document.getElementById("main") ?? document.body;
  const isLoading = () => main.querySelector(LOADING) !== null;
  let frame = 0;
  let settling = 0;
  const forget = () => {
    cancelAnimationFrame(frame);
    clearTimeout(settling);
    settling = 0;
  };
  const stop = () => {
    observer.disconnect();
    forget();
    clearTimeout(giveUp);
  };
  const look = () => {
    forget();
    if (isLoading()) return;
    // The first frame draws it and the second begins once that one is on the screen.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame((shownAt) => {
        settling = window.setTimeout(() => {
          stop();
          ready(shownAt);
        }, STAYS_READY_MS);
      });
    });
  };
  // A page that has been drawn and changes a word stays ready; one that starts to load does not.
  const observer = new MutationObserver(() => {
    if (!settling || isLoading()) look();
  });
  const giveUp = window.setTimeout(stop, GIVE_UP_MS);
  observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-busy"] });
  look();
  return stop;
}

/** The page itself, as a request: only an arrival has one that is not among the browser's resources. */
function arrival(path: string): { connecting: Span; page: Request } | null {
  const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!entry) return null;
  return {
    connecting: { start: 0, end: entry.requestStart },
    page: { kind: "page", start: entry.requestStart, sent: entry.requestStart, answered: entry.responseStart, end: entry.responseEnd || entry.responseStart, took: tookFor(path, entry.requestStart) },
  };
}

/** Called when a page has opened: the first time on arriving, then for each next one. */
export function pageOpened(path: string) {
  // A check that drives a browser is not someone waiting for a page.
  if (navigator.webdriver) return;
  const first = open === null && performance.now() < GIVE_UP_MS;
  if (open === null) listen();
  leave();
  const now = performance.now();
  const start = first ? 0 : now - lastPress < PRESS_OPENS_WITHIN_MS ? lastPress : now;
  lastPress = -Infinity;
  if (!first) {
    // What a press asked for before the page changed belongs to it, and so does what was still on its way when it came.
    const since = ({ end }: Span) => end > start;
    seen = { ...nothingSeen(), requests: seen.requests.filter(since), scripts: seen.scripts.filter(since) };
  }
  const visit: Open = { path, first, start, measured: null };
  open = visit;
  if (document.visibilityState === "hidden") return;
  stopWaiting = whenReady((shownAt) => {
    stopWaiting = null;
    // The browser hands its times over a moment later.
    const read = () => open === visit && (visit.measured = measureVisit(visit, Math.max(shownAt, first ? now : 0)));
    if ("requestIdleCallback" in window) requestIdleCallback(read, { timeout: 1_000 });
    else setTimeout(read, 200);
  });
}

function measureVisit({ path, first, start }: Open, usableAt: number): Measured {
  const arrived = first ? arrival(path) : null;
  const end = first ? Math.max(usableAt, seen.largestPaint) : usableAt;
  // A page asked for before the press is only waited for from the press on.
  const since = (at: number) => Math.max(0, at - start);
  const from = <Timed extends Span>(timed: Timed): Timed => ({ ...timed, start: since(timed.start), end: since(timed.end) });
  const requests: Request[] = seen.requests
    .filter((request) => request.end > start && !request.reports)
    // The pages a reader may open next are fetched ahead, and hold nothing up.
    .filter(({ page }) => page === null || page === path)
    .map((request) => ({ ...from(request), sent: since(request.sent), answered: since(request.answered), took: request.kind === "page" ? tookFor(path, request.sent) : request.took }));
  if (arrived) requests.push(arrived.page);
  return measure({ end: end - start, connecting: arrived?.connecting ?? null, requests, scripts: seen.scripts.map(from) });
}

/** The page is closed, hidden or left for the next one: what is known of it goes out. A page left before it was ready is not a visit. */
function leave() {
  stopWaiting?.();
  stopWaiting = null;
  const left = open;
  if (!left?.measured) return;
  const { measured } = left;
  // Hidden and shown again is not a second visit.
  left.measured = null;
  const presses = seen.presses.filter((press) => press.start > left.start).map((press) => press.end - press.start);
  reportSpeed({
    path: left.path,
    first: left.first,
    ...measured,
    trip_ms: tripTime(seen.requests),
    press_ms: presses.length > 0 ? Math.max(...presses) : null,
    frames_kept: scrolling.frames > 0 ? scrolling.kept / scrolling.frames : null,
    shift: worstShift(seen.shifts),
  });
  scrolling.frames = scrolling.kept = 0;
}

/** How far things jumped in the worst stretch: a run of jumps less than a second apart, five seconds at most. */
function worstShift(shifts: Seen["shifts"]): number {
  let worst = 0;
  let sum = 0;
  let began = -Infinity;
  let last = -Infinity;
  for (const { at, value } of shifts) {
    if (at - last > 1_000 || at - began > 5_000) {
      sum = 0;
      began = at;
    }
    last = at;
    sum += value;
    worst = Math.max(worst, sum);
  }
  return worst;
}
