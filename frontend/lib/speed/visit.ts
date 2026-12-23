import { coveredWithin, type ServerTime, type Span } from "./timing";

export const PARTS = ["connecting", "network", "server", "database", "code", "drawing"] as const;
export type Part = (typeof PARTS)[number];
export type Parts = Record<Part, number>;

export type StepKind = Part | "page" | "files" | "asked" | "downloading";
/** What went on, when it began and how long it took, in milliseconds from the start of the visit. */
export type Step = [kind: StepKind, start: number, took: number];

/** Something the page waited for. */
export interface Request extends Span {
  /** The page itself, what it is made of (styles, scripts, fonts, pictures), or what it asked the API for. */
  kind: "page" | "files" | "asked";
  /** When it left: until then it waited for a connection. */
  sent: number;
  /** When its first byte came. */
  answered: number;
  /** What the server says it took. Without it the wait counts as network. */
  took: ServerTime | null;
}

/** One opened page as the browser saw it, in milliseconds from the press or from arriving. */
export interface Visit {
  /** When it could be used. */
  end: number;
  /** Finding the server and agreeing on encryption. Only an arrival has it. */
  connecting: Span | null;
  requests: readonly Request[];
  /** When scripts kept the page busy. */
  scripts: readonly Span[];
}

export interface Measured {
  parts: Parts;
  /** Requests that each waited for the one before: every one pays the distance again. */
  trips: number;
  steps: Step[];
}

/** An answer out of the browser's own memory is there at once, and is no trip. */
const FROM_MEMORY_MS = 3;
/** Two clocks of one browser agree to about this. */
const SAME_MOMENT_MS = 1;
/** Shorter than this is not a step worth reading. */
const SHORTEST_STEP_MS = 1;
const MOST_STEPS = 24;

/** One link of the chain that held the page up: a request, or as much of it as counted. */
type Link = { request: Request; until: number };

/**
 * The requests that held the page up, first to last: from the moment it could be used back to the start, each time the one that
 * ended last before the next began. What ran beside them did not make the wait longer.
 */
function chain(visit: Visit): Link[] {
  const waited = visit.requests.filter((request) => request.end - request.start > FROM_MEMORY_MS && request.start < visit.end);
  const links: Link[] = [];
  let cursor = visit.end;
  for (;;) {
    const before = waited.filter((request) => request.start < cursor - SAME_MOMENT_MS);
    const ended = before.filter((request) => request.end <= cursor + SAME_MOMENT_MS).sort((a, b) => b.end - a.end)[0];
    // A page still arriving names the files it needs, so they wait for its first byte and not for its last.
    const arriving = before.find((request) => request.kind === "page" && request.end > cursor && request.answered <= cursor);
    const request = arriving && (!ended || ended.end < arriving.answered) ? arriving : ended;
    if (!request) return links.reverse();
    links.push({ request, until: Math.min(request.end, cursor) });
    cursor = request.start;
  }
}

/** Splits one link into the way there, the server, the database, and the way back with the download. */
function spanSteps({ request, until }: Link): Step[] {
  const length = until - request.start;
  const server = Math.min(request.took?.server ?? 0, length);
  const database = Math.min(request.took?.database ?? 0, server);
  // The way there is half of what is left of the wait. A page that streams answers before the server is done, so nothing may be left.
  const there = request.took ? Math.max(0, Math.min(request.answered, until) - request.start - server) / 2 : Math.max(0, Math.min(request.answered, until) - request.start);
  const worked = request.start + there;
  return [
    [request.kind, request.start, there],
    ["server", worked, server - database],
    ["database", worked + server - database, database],
    ["downloading", worked + server, until - worked - server],
  ];
}

const PART_OF: Record<StepKind, Part> = {
  connecting: "connecting",
  network: "network",
  page: "network",
  files: "network",
  asked: "network",
  downloading: "network",
  server: "server",
  database: "database",
  code: "code",
  drawing: "drawing",
};

/** Between two requests the page's code was deciding what to ask; after the last one it ran, and what it did not take was drawing. */
function idleSteps(gap: Span, isLast: boolean, scripts: readonly Span[]): Step[] {
  const length = gap.end - gap.start;
  const code = isLast ? coveredWithin(gap, scripts) : length;
  return [
    ["code", gap.start, code],
    ["drawing", gap.start + code, length - code],
  ];
}

/** Where the time of a visit went. The parts add up to the whole of it. */
export function measure(visit: Visit): Measured {
  const links = chain(visit);
  const steps: Step[] = [];
  let at = 0;
  if (visit.connecting) {
    steps.push(["connecting", visit.connecting.start, visit.connecting.end - visit.connecting.start]);
    at = visit.connecting.end;
  }
  for (const link of links) {
    const start = Math.max(at, link.request.start);
    if (start > at) steps.push(...idleSteps({ start: at, end: start }, false, visit.scripts));
    steps.push(...spanSteps({ request: { ...link.request, start }, until: link.until }));
    at = Math.max(at, link.until);
  }
  if (visit.end > at) steps.push(...idleSteps({ start: at, end: visit.end }, true, visit.scripts));

  const parts: Parts = { connecting: 0, network: 0, server: 0, database: 0, code: 0, drawing: 0 };
  for (const [kind, , took] of steps) parts[PART_OF[kind]] += took;

  return { parts, trips: links.length, steps: longest(steps) };
}

/** The way to the server and back once: the shortest of what the API was asked, or null when nothing was. */
export function tripTime(requests: readonly Request[]): number | null {
  const ways = requests.flatMap(({ kind, sent, answered, took }) => (kind === "asked" && took && answered - sent > FROM_MEMORY_MS ? [Math.max(0, answered - sent - took.server)] : []));
  return ways.length > 0 ? Math.min(...ways) : null;
}

/** The steps worth reading, in order: the shortest go first when there are too many. */
function longest(steps: Step[]): Step[] {
  const shown = steps.filter(([, , took]) => took >= SHORTEST_STEP_MS);
  if (shown.length <= MOST_STEPS) return shown;
  const shortestKept = shown.map(([, , took]) => took).sort((a, b) => b - a)[MOST_STEPS - 1];
  return shown.filter(([, , took]) => took >= shortestKept).slice(0, MOST_STEPS);
}
