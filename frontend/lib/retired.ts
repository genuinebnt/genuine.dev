import { API } from "./api";
import { PROXY_PATIENCE_MS } from "./speed/answers";

/** A page the owner retired on purpose (`metadata.retired`); the API answers 410 for its address. */
export type RetiredPage = {
  path: string;
  title: string;
  retired_on: string;
  note: string | null;
  see: { label: string; href: string } | null;
};

/** Set by the proxy on the request it rewrites to `/gone`, naming the retired address. */
export const RETIRED_PATH_HEADER = "x-retired-path";

const REFRESH_MS = 60_000;
let cached: { pages: RetiredPage[]; fetchedAt: number } | null = null;

/** The retired pages, remembered for a minute: the proxy asks on every request. An unreachable API means none, so the site keeps serving. */
export async function loadRetired(): Promise<RetiredPage[]> {
  if (cached && Date.now() - cached.fetchedAt < REFRESH_MS) return cached.pages;
  let pages: RetiredPage[] = [];
  try {
    const res = await fetch(`${API}/api/retired`, { cache: "no-store", signal: AbortSignal.timeout(PROXY_PATIENCE_MS) });
    if (res.ok) pages = (await res.json()) as RetiredPage[];
  } catch {
    // Served without the list until the next refresh.
  }
  cached = { pages, fetchedAt: Date.now() };
  return pages;
}

export async function findRetired(path: string): Promise<RetiredPage | null> {
  return (await loadRetired()).find((page) => page.path === path) ?? null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sep 28", or "Sep 28, 2025" when it isn't this year. Reads the date as written: no timezone shifts it a day. */
export function retiredOnLabel(isoDate: string, today: Date = new Date()): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const label = `${MONTHS[(month ?? 1) - 1]} ${day}`;
  return year === today.getFullYear() ? label : `${label}, ${year}`;
}
