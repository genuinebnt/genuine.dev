import { API } from "./apiBase";
import type { StatusHistory } from "./siteStatus";

/** How often the status page asks again; a minute-old probe is the freshest the site figure can be. */
export const HEALTH_BEAT_MS = 15_000;
export const SITE_REFRESH_EVERY = 4;

/** One reading of the three layers the page names: the site (the outside probe), the API (this browser's round trip) and the database. */
export type HealthReading = { site: number | null; api: number; database: number };

/** Answers slower than this read as slow rather than fine. */
const SLOW_MS = { site: 800, api: 400, database: 100 } as const;

export function healthTone(layer: keyof HealthReading, ms: number | null): "ok" | "slow" | "none" {
  if (ms === null) return "none";
  return ms > SLOW_MS[layer] ? "slow" : "ok";
}

/** `41 ms`, or a dash where nothing answered. */
export function formatMs(ms: number | null): string {
  return ms === null ? "–" : `${Math.round(ms)} ms`;
}

/** Reads `/api/status` for the database and times the round trip for the API; null when the API doesn't answer. */
export async function readApiHealth(): Promise<{ api: number; database: number } | null> {
  const started = performance.now();
  try {
    const res = await fetch(`${API}/api/status`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { db_ms: number };
    return { api: performance.now() - started, database: body.db_ms };
  } catch {
    return null;
  }
}

/** The outside probe's latest answer time, which is the only honest "site" figure from inside a browser. */
export async function readSiteLatency(): Promise<number | null> {
  try {
    const res = await fetch(`${API}/api/status/history`, { cache: "no-store" });
    if (!res.ok) return null;
    const probe = ((await res.json()) as StatusHistory).latest_probe;
    return probe?.ok && probe.latency_ms !== null ? probe.latency_ms : null;
  } catch {
    return null;
  }
}
