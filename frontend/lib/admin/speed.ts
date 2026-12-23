import type { Part, Parts, Step as VisitStep, StepKind } from "../speed/visit";
import { PARTS } from "../speed/visit";
import { authed } from "./client";
import { RANGES, browserZone, oneOf, type Range, type Step } from "./figures";

/** Analytics → Speed (docs/redesign/SpeedPage.html): what the server says of the opened pages, and the words for it. */

// ── Payloads (GET /api/admin/analytics/speed and /speed/log) ─────────────────

export type OpenedBy = "owner" | "readers";
export type Device = "phone" | "computer";
export type Felt = "fast" | "fine" | "slow";
export type Shown = "all" | "not_fast" | "slow";

export const PERCENTILES = ["p50", "p90", "p95", "p99"] as const;
export type Percentile = (typeof PERCENTILES)[number];
/** The parts at each of `PERCENTILES`; `null` when nothing was opened. */
export type AtPercentiles = [Parts | null, Parts | null, Parts | null, Parts | null];

export const partsAt = (parts: AtPercentiles, percentile: Percentile) => parts[PERCENTILES.indexOf(percentile)];

export interface SpeedTile {
  usual: number | null;
  previous: number | null;
  slow: number | null;
  spark: (number | null)[];
}

export interface SpeedRow {
  key: string;
  name: string;
  visits: number;
  parts: AtPercentiles;
  slow: number | null;
}

export type RowGroup = "page" | "country" | "device";

export interface SpeedReport {
  range: Range;
  /** When the first page still kept was opened. */
  first_at: string | null;
  step: Step;
  steps: string[];
  opened: { everyone: number; owner: number; readers: number };
  felt: { fast: number; fine: number; slow: number; held_up: { part: Part; visits: number }[] };
  once_open: { press_ms: number | null; frames_kept: number | null; shift: number | null };
  where_it_goes: { first: AtPercentiles; next: AtPercentiles };
  tiles: Record<"network" | "server" | "database" | "drawing", SpeedTile>;
  bars: { visits: number; parts: AtPercentiles; p50: number | null; p95: number | null; p99: number | null }[];
  rows: Record<RowGroup, SpeedRow[]>;
  trips: { country: string; ms: number }[];
}

export interface SpeedLine {
  id: number;
  at: string;
  path: string;
  page: string;
  country: string;
  phone: boolean;
  first: boolean;
  parts: Parts;
  total: number;
  trips: number;
  felt: Felt;
  held_up_by: Part;
  usual_ms: number;
  steps: VisitStep[] | null;
}

export interface SpeedLog {
  lines: SpeedLine[];
  more: boolean;
}

/** Which visits the page looks at. */
export interface SpeedFilter {
  range: Range;
  who: OpenedBy | null;
  device: Device | null;
  /** The key of a row of pages, `/writing/*`. */
  page: string | null;
  /** A country's code; empty for those not known. */
  country: string | null;
}

function filterParams({ range, who, device, page, country }: SpeedFilter): URLSearchParams {
  const params = new URLSearchParams({ range, tz: browserZone() });
  if (who) params.set("who", who);
  if (device) params.set("device", device);
  if (page !== null) params.set("page", page);
  if (country !== null) params.set("country", country);
  return params;
}

export const fetchSpeed = async (filter: SpeedFilter, signal?: AbortSignal): Promise<SpeedReport> =>
  (await authed(`/api/admin/analytics/speed?${filterParams(filter)}`, { signal })).json();

export async function fetchSpeedLog(filter: SpeedFilter, narrow: Pick<SpeedView, "shown" | "heldUpBy">, before?: number, signal?: AbortSignal): Promise<SpeedLog> {
  const params = filterParams(filter);
  params.set("shown", narrow.shown);
  if (narrow.heldUpBy) params.set("held_up_by", narrow.heldUpBy);
  if (before !== undefined) params.set("before", String(before));
  return (await authed(`/api/admin/analytics/speed/log?${params}`, { signal })).json();
}

// ── The page's address ───────────────────────────────────────────────────────

export interface SpeedView extends SpeedFilter {
  view: "overview" | "log";
  shown: Shown;
  heldUpBy: Part | null;
}

/** What only the log can be narrowed to, with nothing narrowed. */
export const WHOLE_LOG = { shown: "all", heldUpBy: null, page: null, country: null } satisfies Partial<SpeedView>;

/** What the address asks for. Links in insights and a reload land on the same view, so anything it does not know is left out. */
export function readSpeedView(params: URLSearchParams): SpeedView {
  const log = params.get("view") === "log";
  return {
    view: log ? "log" : "overview",
    range: oneOf(RANGES, params.get("range")) ?? "7d",
    who: oneOf(["owner", "readers"], params.get("who")),
    device: oneOf(["phone", "computer"], params.get("device")),
    page: log ? params.get("page") : null,
    country: log ? params.get("country") : null,
    shown: (log && oneOf(["not_fast", "slow"], params.get("shown"))) || "all",
    heldUpBy: log ? oneOf(PARTS, params.get("held_up_by")) : null,
  };
}

/** The address of a view, with only what is not the default in it. */
export function speedViewHref(view: SpeedView): string {
  const params = new URLSearchParams();
  if (view.view === "log") params.set("view", "log");
  if (view.range !== "7d") params.set("range", view.range);
  if (view.who) params.set("who", view.who);
  if (view.device) params.set("device", view.device);
  if (view.view === "log") {
    if (view.page !== null) params.set("page", view.page);
    if (view.country !== null) params.set("country", view.country);
    if (view.shown !== "all") params.set("shown", view.shown);
    if (view.heldUpBy) params.set("held_up_by", view.heldUpBy);
  }
  const query = params.toString();
  return `/admin/analytics/speed${query ? `?${query}` : ""}`;
}

// ── Words and figures ────────────────────────────────────────────────────────

/** Each part's name, how a sentence calls it, and its colour. The colours are the same on the page, in the header and in the log. */
export const PART: Record<Part, { name: string; inWords: string; color: string }> = {
  connecting: { name: "Connecting", inWords: "connecting", color: "var(--dim)" },
  network: { name: "Network", inWords: "the network", color: "var(--fnc)" },
  server: { name: "Server", inWords: "the server", color: "var(--acc)" },
  database: { name: "Database", inWords: "the database", color: "var(--vio)" },
  code: { name: "Page code", inWords: "the page’s code", color: "var(--warn)" },
  drawing: { name: "Drawing", inWords: "drawing the page", color: "var(--grn)" },
};

export const FELT: Record<Felt, { name: string; color: string }> = {
  fast: { name: "Fast", color: "var(--grn)" },
  fine: { name: "Fine", color: "var(--warn)" },
  slow: { name: "Slow", color: "var(--bad)" },
};

/** Everything but the way there and back, which no change to the site makes shorter. */
export const GOAL_MS = 100;

/** `0.4 ms`, `38 ms`, `1.3 s`: a decimal where a millisecond is much. */
export function msText(ms: number | null): string {
  if (ms === null) return "–";
  if (ms >= 9_950) return `${Math.round(ms / 1000)} s`;
  if (ms >= 995) return `${(ms / 1000).toFixed(1)} s`;
  return ms >= 9.95 || ms < 0.05 ? `${Math.round(ms)} ms` : `${ms.toFixed(1)} ms`;
}

export const totalOf = (parts: Parts) => PARTS.reduce((sum, part) => sum + parts[part], 0);
export const withoutNetwork = (parts: Parts) => totalOf(parts) - parts.network - parts.connecting;

/** `▲ 18%`, or `same` where a change is not worth reading. */
export function changeText(value: number | null, previous: number | null): string | null {
  if (value === null || !previous) return null;
  const change = Math.round((value / previous - 1) * 100);
  return Math.abs(change) < 3 ? "same" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("en-US")}%`;
}

const COUNTRY_NAMES = new Intl.DisplayNames("en", { type: "region", fallback: "code" });
/** Cloudflare's codes for a visit through Tor and for one it could not place. */
const NO_COUNTRY: Record<string, string> = { "": "Country not known", XX: "Country not known", T1: "Tor" };

export function countryName(code: string): string {
  if (code in NO_COUNTRY) return NO_COUNTRY[code];
  try {
    return COUNTRY_NAMES.of(code) ?? code;
  } catch {
    return code;
  }
}

export const rowName = (group: RowGroup, row: Pick<SpeedRow, "key" | "name">) => (group === "country" ? countryName(row.key) : row.name);

/** `India, phone, first page`. */
export const lineNote = (line: Pick<SpeedLine, "country" | "phone" | "first">) =>
  `${countryName(line.country)}, ${line.phone ? "phone" : "computer"}, ${line.first ? "first page" : "next page"}`;

export const tripsText = (trips: number) => (trips === 0 ? "no trip to the server" : trips === 1 ? "1 trip" : `${trips} trips one after another`);

const STEP: Record<StepKind, { name: string; part: Part }> = {
  connecting: { name: "Connected, with encryption", part: "connecting" },
  network: { name: "On the way", part: "network" },
  page: { name: "The page", part: "network" },
  files: { name: "Its styles and scripts", part: "network" },
  asked: { name: "What it asks the API", part: "network" },
  server: { name: "Server worked", part: "server" },
  database: { name: "Database answered", part: "database" },
  downloading: { name: "Downloading", part: "network" },
  code: { name: "Page code ran", part: "code" },
  drawing: { name: "Drawn and usable", part: "drawing" },
};
/** The second request in a row of one kind, and each after that: every one of them waited. */
const ONE_MORE: Partial<Record<StepKind, readonly string[]>> = {
  files: ["More styles and scripts"],
  asked: ["Needed the answer before it", "And that one too", "And one more"],
};
const ON_THE_WAY: readonly StepKind[] = ["page", "files", "asked"];

export interface NamedStep {
  name: string;
  color: string;
  start: number;
  took: number;
}

/** The steps of a visit in words, in order. */
export function namedSteps(steps: readonly VisitStep[]): NamedStep[] {
  const times: Partial<Record<StepKind, number>> = {};
  return steps.map(([kind, start, took]) => {
    const before = times[kind] ?? 0;
    times[kind] = before + 1;
    const again = ONE_MORE[kind];
    const name = before > 0 && again ? again[Math.min(before, again.length) - 1] : STEP[kind].name;
    return { name: ON_THE_WAY.includes(kind) ? `${name}: on the way` : name, color: PART[STEP[kind].part].color, start, took };
  });
}
