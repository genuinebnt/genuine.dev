import { authed } from "./client";

export interface Delta {
  pct: number;
  direction: "up" | "down";
}
export interface Card {
  key: string;
  label: string;
  value: number;
  unit: string;
  decimals: number;
  tone: "acc" | "blue" | "warn" | "green";
  good_up: boolean;
  delta: Delta | null;
  note: string | null;
  spark: number[];
}
export interface StatusPoint {
  label: string;
  iso: string;
  s2: number;
  s3: number;
  s4: number;
  s5: number;
  total: number;
}
export interface Ranked {
  label: string;
  sub: string | null;
  value: number;
}
export interface Portion {
  label: string;
  value: number;
  pct: number;
}
export interface ContentRow {
  rank: number;
  title: string;
  path: string;
  views: number;
  avg_time: string;
  trend: Delta | null;
}
export interface Heatmap {
  /** 7 rows Mon..Sun × 24 shading levels (0..4). */
  rows: number[][];
  /** Same shape as `rows`, holding the raw visit counts. */
  counts: number[][];
  peak: number;
}
export interface WindowMeta {
  label: string;
  days: string;
  compare_label: string | null;
}
export interface LatencyBreakdown {
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  avg: number;
}
export interface Dashboard {
  window: WindowMeta;
  cards: Card[];
  status_series: StatusPoint[];
  top_paths: Ranked[];
  heatmap: Heatmap;
  new_returning: Portion[];
  top_content: ContentRow[];
  sources: Portion[];
  devices: Portion[];
  referrers: Ranked[];
  countries: Portion[];
  latency: LatencyBreakdown;
  methods: Portion[];
}
export interface LogRow {
  time: string;
  method: string;
  path: string;
  status: number;
  latency_ms: number;
  ip: string | null;
}
export interface HealthComponent {
  label: string;
  ok: boolean;
  detail: string;
}
export interface Health {
  components: HealthComponent[];
}

export type CompareMode = "prev_period" | "prev_week" | "prev_month" | "yoy" | "none";

export interface RangeParams {
  range?: string;
  from?: string;
  to?: string;
  compare?: CompareMode;
}

function qs(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

export const getAnalytics = async (params: RangeParams): Promise<Dashboard> =>
  (
    await authed(
      `/api/admin/analytics${qs({
        range: params.range,
        from: params.from,
        to: params.to,
        compare: params.compare,
      })}`,
    )
  ).json();

export const getAnalyticsLogs = async (
  params: RangeParams & { limit?: number },
): Promise<LogRow[]> =>
  (
    await authed(
      `/api/admin/analytics/logs${qs({
        range: params.range,
        from: params.from,
        to: params.to,
        compare: params.compare,
        limit: params.limit?.toString(),
      })}`,
    )
  ).json();

export const getAnalyticsHealth = async (): Promise<Health> =>
  (await authed("/api/admin/analytics/health")).json();

export interface DiskUsage {
  mount: string;
  used_bytes: number;
  total_bytes: number;
}
export interface SystemSnapshot {
  cpu_pct: number;
  mem_used_bytes: number;
  mem_total_bytes: number;
  swap_used_bytes: number;
  swap_total_bytes: number;
  disks: DiskUsage[];
  disk_read_bytes_per_sec: number;
  disk_write_bytes_per_sec: number;
  net_rx_bytes_per_sec: number;
  net_tx_bytes_per_sec: number;
  /** `null` where the host doesn't report a load average. */
  load_average: { one: number; five: number; fifteen: number } | null;
  /** `null` where the host doesn't report its uptime. */
  uptime_secs: number | null;
}
export interface SystemMetricsResponse {
  current: SystemSnapshot;
  history: SystemSnapshot[];
}

export const getAnalyticsSystem = async (): Promise<SystemMetricsResponse> =>
  (await authed("/api/admin/analytics/system")).json();
