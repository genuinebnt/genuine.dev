import type { MapPoint } from "./api";

/** Discover's four views (the board's segmented control). */
export type DiscoverMode = "passages" | "path" | "map" | "surprise";

/** `short` is the phone label; `phone: false` views are left off the phone board. */
export const DISCOVER_MODES: { mode: DiscoverMode; label: string; short: string; phone: boolean }[] = [
  { mode: "passages", label: "Passages", short: "Passages", phone: true },
  { mode: "path", label: "Reading path", short: "Path", phone: true },
  { mode: "map", label: "Map", short: "Map", phone: true },
  { mode: "surprise", label: "Surprise me", short: "Surprise", phone: false },
];

/** Offered `k` values. Each one re-runs the real query, so recall actually moves. */
export const K_CHOICES = [3, 5, 8, 12];
const DEFAULT_K = 5;

/** Everything the page is showing, as it appears in the URL: links are the controls. */
export type DiscoverState = {
  mode: DiscoverMode;
  k: number;
  /** The page searched from. */
  from?: string;
  /** A typed question; when present it, not `from`, drives Passages. */
  question?: string;
  /** Which far-but-related page "Surprise me" shows; "Another" adds one. */
  turn: number;
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

export function parseDiscoverParams(params: RawParams): DiscoverState {
  const mode = DISCOVER_MODES.find((m) => m.mode === first(params.mode))?.mode ?? "passages";
  const k = Number(first(params.k));
  const turn = Number(first(params.turn));
  return {
    mode,
    k: K_CHOICES.includes(k) ? k : DEFAULT_K,
    from: first(params.from),
    question: first(params.q),
    turn: Number.isInteger(turn) && turn > 0 ? turn : 0,
  };
}

/**
 * The URL for `state` with `changes` applied, defaults left out so links stay short.
 * Picking a page ends a question (`question: undefined`), and any change but
 * "Another" starts the surprise over.
 */
export function discoverHref(state: DiscoverState, changes: Partial<DiscoverState> = {}): string {
  const next = { ...state, turn: 0, ...changes };
  const params = new URLSearchParams();
  if (next.question) params.set("q", next.question);
  else if (next.from) params.set("from", next.from);
  if (next.mode !== "passages") params.set("mode", next.mode);
  if (next.k !== DEFAULT_K) params.set("k", String(next.k));
  if (next.turn > 0) params.set("turn", String(next.turn));
  const query = params.toString();
  return query ? `/discover?${query}` : "/discover";
}

export type DistanceBin = {
  /** 0–1 of the tallest bin. */
  height: number;
  /** Holds at least one returned result. */
  returned: boolean;
};

/** How far each search-time bar goes, 0 to 1. The index is not always the faster search, so both are measured against the slower one. */
export function timingShares(approximateMicros: number, exactMicros: number): { approximate: number; exact: number } {
  const slower = Math.max(approximateMicros, exactMicros, 1);
  const share = (micros: number) => Math.max(0.02, micros / slower);
  return { approximate: share(approximateMicros), exact: share(exactMicros) };
}

/**
 * Every page's distance from the search as a histogram, nearest on the left,
 * with the bins the returned results fall in marked: how far into the corpus
 * the answer reached.
 */
export function distanceBins(distances: number[], returned: number[], count = 24): DistanceBin[] {
  if (distances.length === 0) return [];
  const low = Math.min(...distances);
  const high = Math.max(...distances);
  const width = (high - low) / count || 1;
  const binOf = (distance: number) => Math.min(count - 1, Math.floor((distance - low) / width));
  const totals = new Array<number>(count).fill(0);
  distances.forEach((distance) => (totals[binOf(distance)] += 1));
  const marked = new Set(returned.map(binOf));
  const tallest = Math.max(...totals);
  return totals.map((total, index) => ({ height: total / tallest, returned: marked.has(index) }));
}

/**
 * The fallback's histogram: no vectors, so no distance, but every page still has a
 * relevance score. Plotted the same way (best match on the left) with the bins of the
 * `returned` best-scoring pages marked.
 */
export function scoreBins(scores: number[], returned: number, count = 24): DistanceBin[] {
  const best = Math.max(0, ...scores);
  const distances = scores.map((score) => best - score);
  const topDistances = [...distances].sort((a, b) => a - b).slice(0, returned);
  return distanceBins(distances, topDistances, count);
}

/** A topic's patch of the map: where its pages sit and how far they spread. */
export type TopicRegion = {
  topic: string;
  /** Centre, 0–1. */
  x: number;
  y: number;
  /** Spread along each axis, 0–1 (one standard deviation, floored so a lone page still shows). */
  rx: number;
  ry: number;
};

const MIN_SPREAD = 0.06;

export function topicRegions(points: MapPoint[]): TopicRegion[] {
  const byTopic = new Map<string, MapPoint[]>();
  points.forEach((point) => {
    if (!point.topic) return;
    byTopic.set(point.topic, [...(byTopic.get(point.topic) ?? []), point]);
  });
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const spread = (values: number[], centre: number) =>
    Math.max(MIN_SPREAD, Math.sqrt(mean(values.map((v) => (v - centre) ** 2))));
  return [...byTopic.entries()]
    .map(([topic, members]) => {
      const x = mean(members.map((p) => p.x));
      const y = mean(members.map((p) => p.y));
      return {
        topic,
        x,
        y,
        rx: spread(members.map((p) => p.x), x),
        ry: spread(members.map((p) => p.y), y),
      };
    })
    .sort((a, b) => a.topic.localeCompare(b.topic, "en"));
}

/**
 * The dashed ring around the source on the map: just wide enough on each axis
 * to take in every neighbour shown, plus a margin.
 */
export function neighbourRing(source: MapPoint, neighbours: MapPoint[]) {
  const reach = (axis: "x" | "y") =>
    Math.max(0.05, ...neighbours.map((point) => Math.abs(point[axis] - source[axis]))) + 0.03;
  return { x: source.x, y: source.y, rx: reach("x"), ry: reach("y") };
}
