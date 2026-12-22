import { authed } from "./client";

// ── Payloads (GET /api/admin/analytics/readers and /server) ──────────────────

export const READER_RANGES = ["24h", "7d", "30d", "90d"] as const;
/** The four fixed windows, or "since a date" as that many days (`45d`). */
export type ReaderRange = (typeof READER_RANGES)[number] | `${number}d`;

/** The longest "since" the server accepts (`MAX_CUSTOM_DAYS`). */
const LONGEST_SINCE_DAYS = 730;

/** The window that reaches back to the start of `since` (a `YYYY-MM-DD` date), or `null` when that is today, in the future, or too far back. */
export function rangeSince(since: string, now: Date): ReaderRange | null {
  const start = new Date(`${since}T00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const days = Math.ceil((now.getTime() - start.getTime()) / 86_400_000);
  return days >= 2 && days <= LONGEST_SINCE_DAYS ? `${days}d` : null;
}
export const SERVER_RANGES = ["1h", "6h", "24h"] as const;
export type ServerRange = (typeof SERVER_RANGES)[number];

export interface Figure<T> {
  value: T;
  previous: T | null;
  spark: number[];
}

export interface Readers {
  /** False until the first page view ever. */
  has_views: boolean;
  range: ReaderRange;
  compare: boolean;
  topic: string | null;
  topics: { key: string; views: number }[];
  all_views: number;
  kpis: {
    visitors: Figure<number>;
    views: Figure<number>;
    read_to_end: Figure<number | null>;
    subscribers: Figure<number>;
    subscribers_this_week: number;
  };
  bucket: "hour" | "day";
  visitors: { at: string; visitors: number; previous: number | null; top_title: string | null }[];
  top_content: {
    title: string;
    path: string;
    topic: string | null;
    views: number;
    read_to_end: number | null;
    trend: number[];
  }[];
  referrers: { label: string; views: number }[];
  depth: {
    opened: number;
    measured: number;
    past_intro: number | null;
    halfway: number | null;
    three_quarters: number | null;
    end: number | null;
  };
  hours: { grid: number[][]; best: [number, number] | null };
  reading_now: { title: string; path: string; topic: string | null; readers: number; country: string | null }[];
  newsletter: {
    confirmed: number;
    pending: number;
    last_issue: { title: string; queued_at: string; recipients: number; delivered: number } | null;
  };
  engagement: { reactions: ReactionCounts; comments: number };
}

/** The page's headline figures as the assistant is told them. Only counts: referrers and page titles come from outside. */
export function figuresInWords({ kpis, compare }: Pick<Readers, "kpis" | "compare">): string {
  const figure = (name: string, { value, previous }: Figure<number | null>, unit = "") =>
    value === null ? null : `${name} ${value}${unit}${compare && previous !== null ? ` (before: ${previous}${unit})` : ""}`;
  return [figure("visitors", kpis.visitors), figure("views", kpis.views), figure("read to the end", kpis.read_to_end, "%"), figure("subscribers", kpis.subscribers)].filter(Boolean).join(", ");
}

/** Reactions in the window per kind (`like` is the heart; the rest are the reader's one pick). */
export interface ReactionCounts {
  like: number;
  useful: number;
  clear: number;
  thought: number;
}

export interface RequestPoint {
  requests: number;
  errors: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
}

export interface Server {
  range: ServerRange;
  host: {
    name: string | null;
    os: string | null;
    kernel: string | null;
    cpus: number;
    build: string | null;
    started_at: string;
  } | null;
  health: {
    database: boolean;
    connections: number;
    max_connections: number;
    mailer: boolean;
  };
  now: {
    cpu_pct: number;
    mem_used_bytes: number;
    mem_total_bytes: number;
    swap_used_bytes: number;
    swap_total_bytes: number;
    load: [number, number, number] | null;
    disk_used_bytes: number;
    disk_total_bytes: number;
    data_disk: { used_bytes: number; total_bytes: number } | null;
    host_uptime_secs: number | null;
  } | null;
  series: {
    cpu_pct: (number | null)[];
    load: (number | null)[];
    mem_pct: (number | null)[];
    swap_pct: (number | null)[];
  };
  requests: { steps: RequestPoint[]; total: number; errors: number; avg_ms: number; last_day: number };
  routes: { method: string; path: string; p95_ms: number; p99_ms: number; calls: number }[];
  database: { size_bytes: number; documents: number; chunks: number; page_views: number } | null;
  process: { cpu_pct: number; mem_bytes: number; threads: number | null; open_files: number | null } | null;
  log: { status: number; method: string; path: string; latency_ms: number }[];
}

export interface ReadersQuery {
  range: ReaderRange;
  compare: boolean;
  topic: string | null;
  tz: string;
}

export async function fetchReaders(query: ReadersQuery): Promise<Readers> {
  const params = new URLSearchParams({ range: query.range, compare: String(query.compare), tz: query.tz });
  if (query.topic) params.set("topic", query.topic);
  return (await authed(`/api/admin/analytics/readers?${params}`)).json();
}

// ── One post (GET /api/admin/analytics/posts/{slug}) ─────────────────────────

export interface PostPerformance {
  slug: string;
  title: string;
  path: string;
  topic: string | null;
  range: ReaderRange;
  include_demo: boolean;
  views: number;
  readers: number;
  read_through: number | null;
  measured: number;
  /** Measured views per deepest quarter reached: 0, 25, 50, 75, 100. */
  depth: { percent: number; views: number }[];
  read_time: { median_seconds: number | null; estimate_seconds: number };
  bucket: "hour" | "day";
  readers_over_time: { at: string; readers: number }[];
  referrer_classes: { label: string; views: number }[];
  referrer_hosts: { label: string; views: number }[];
  min_referrer_visits: number;
  subscribers_first_day: number | null;
  reactions: ReactionCounts;
  /** The paragraph several readers went back to; null until enough of them did. */
  most_reread: { paragraph: number; section: string | null; views: number } | null;
}

export async function fetchPostPerformance(
  slug: string,
  range: ReaderRange,
  includeDemo: boolean,
): Promise<PostPerformance> {
  const params = new URLSearchParams({ range, include_demo: String(includeDemo) });
  return (await authed(`/api/admin/analytics/posts/${encodeURIComponent(slug)}?${params}`)).json();
}

/** The slug of a post's page path, or `null` for any other page. */
export function postSlug(path: string): string | null {
  return /^\/(?:writing|posts)\/([^/]+)$/.exec(path)?.[1] ?? null;
}

/** 95 → "1m 35s", 40 → "40s": time on a page as a person says it. */
export function durationText(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
}

export async function fetchServer(range: ServerRange): Promise<Server> {
  return (await authed(`/api/admin/analytics/server?range=${range}`)).json();
}

// ── Formatting ───────────────────────────────────────────────────────────────

/** 812, 21.5k, 1.2M: short enough for a tile. */
export function compactNumber(value: number): string {
  if (Math.abs(value) < 1000) return String(Math.round(value));
  const [unit, size] = Math.abs(value) < 1_000_000 ? ["k", 1000] : ["M", 1_000_000];
  const scaled = value / size;
  return `${scaled < 100 ? scaled.toFixed(1).replace(/\.0$/, "") : Math.round(scaled)}${unit}`;
}

/** "▲ 18% vs previous" for counts; `null` when there is nothing to compare with. */
export function changeText(value: number, previous: number | null): string | null {
  if (previous === null || previous === 0) return null;
  const pct = Math.round(((value - previous) / previous) * 100);
  return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs previous`;
}

/** "▼ 3 pts" for shares, which change in points rather than percent. */
export function pointsText(value: number | null, previous: number | null): string | null {
  if (value === null || previous === null) return null;
  const pts = value - previous;
  return `${pts >= 0 ? "▲" : "▼"} ${Math.abs(pts)} pts`;
}

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

/** 41 MB, 2.9 GB. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 && unit > 0 ? value.toFixed(1).replace(/\.0$/, "") : Math.round(value)} ${BYTE_UNITS[unit]}`;
}

/** "2 d", "5 h", "12 min": a span of time rounded down to its largest unit. */
export function shortSpan(milliseconds: number): string {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

/** How long ago `since` was, as `shortSpan`. */
export function shortDuration(since: Date, now: Date): string {
  return shortSpan(now.getTime() - since.getTime());
}

/** A topic key as a label: "distributed" → "Distributed". */
export function topicLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/-/g, " ");
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_LABELS = WEEKDAYS;

/** "Tue 09:00–11:00" for the two hours starting at `hour` on `weekday` (Monday = 0). */
export function slotText([weekday, hour]: [number, number]): string {
  const pad = (h: number) => String(h % 24).padStart(2, "0");
  return `${WEEKDAYS[weekday]} ${pad(hour)}:00–${pad(hour + 2)}:00`;
}

/** The short name of a time zone ("CET", "GMT+5:30") as the reader's browser writes it. */
export function zoneAbbreviation(zone: string, at: Date): string {
  const part = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "short" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? zone;
}

// ── Charts ───────────────────────────────────────────────────────────────────

/**
 * An SVG path through `values`, spread across `width` and scaled so `max` touches
 * the top. `null` values break the line, so a gap in the data shows as a gap.
 */
export function linePath(values: (number | null)[], width: number, height: number, max: number): string {
  if (values.length === 0) return "";
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const top = max > 0 ? max : 1;
  let path = "";
  let drawing = false;
  values.forEach((value, i) => {
    if (value === null) {
      drawing = false;
      return;
    }
    const x = (i * step).toFixed(1);
    const y = (height - (Math.min(value, top) / top) * (height - 4)).toFixed(1);
    path += `${drawing ? "L" : "M"}${x} ${y} `;
    drawing = true;
  });
  return path.trim();
}

/** The filled area under `linePath`. Each unbroken run of values closes down to the baseline on its own, so a gap stays empty. */
export function areaPath(values: (number | null)[], width: number, height: number, max: number): string {
  return linePath(values, width, height, max)
    .split(/(?=M)/)
    .filter((run) => run.includes("L"))
    .map((run) => {
      const [first, last] = [run.slice(1), run.slice(run.lastIndexOf("L") + 1)].map((point) => point.split(" ")[0]);
      return `${run.trim()} L${last} ${height} L${first} ${height} Z`;
    })
    .join(" ");
}

/** How many minutes one step of the Server charts covers: every range is drawn as sixty of them. */
const STEP_MINUTES: Record<ServerRange, number> = { "1h": 1, "6h": 6, "24h": 24 };

/** When a step of a Server chart was, from now: "now", "23 min ago", "3 h 12 min ago". */
export function stepAgo(range: ServerRange, step: number, steps: number): string {
  const minutes = (steps - 1 - step) * STEP_MINUTES[range];
  if (minutes <= 0) return "now";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${[hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ")} ago`;
}

/** The largest value, or `fallback` when there is none worth scaling to. */
export function peak(values: (number | null)[], fallback = 1): number {
  const largest = Math.max(0, ...values.map((v) => v ?? 0));
  return largest > 0 ? largest : fallback;
}

/** A heatmap cell's opacity (0–95) relative to the busiest cell, as the board shades it. */
export function heatLevel(views: number, busiest: number): number {
  return busiest > 0 ? Math.round(Math.min(95, (views / busiest) * 95)) : 0;
}

/** The answer, and the assistant conversation it was written into, so the dock can open it with follow-ups. */
/** `thread` is missing from a server that has not been updated yet; the card then opens the answer panel instead. */
export type AnalyticsAnswer = { answer: string; thread?: string };

/** Asks the AI about the Readers view's current range and topic. */
export async function askAnalytics(question: string, query: ReadersQuery): Promise<AnalyticsAnswer> {
  const res = await authed("/api/admin/analytics/ask", {
    method: "POST",
    body: JSON.stringify({ question, range: query.range, topic: query.topic, tz: query.tz }),
  });
  return (await res.json()) as AnalyticsAnswer;
}
