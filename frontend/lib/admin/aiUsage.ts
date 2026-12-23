import { stepLabel } from "../agent/steps";
import { dayKey, formatDay, formatTime } from "../dates";
import { authed } from "./client";

// ── Payloads (GET /api/admin/ai/report and /log) ─────────────────────────────

export const USAGE_RANGES = ["24h", "7d", "30d", "90d"] as const;
export type UsageRange = (typeof USAGE_RANGES)[number];
export type StartedBy = "owner" | "reader" | "itself";
export type Split = "feature" | "model" | "who";
export type Measure = "tokens" | "requests";

export interface UsageCell {
  /** Which step, counted from the first. */
  step: number;
  group: string;
  /** Empty for a request from before models were written down. */
  model: string;
  who: string;
  requests: number;
  failed: number;
  sent: number;
  back: number;
}

export interface UsageRow {
  key: string;
  name: string;
  requests: number;
  failed: number;
  tokens: number;
  wait_ms: number | null;
}

export type JobKey = "search" | "glossary" | "wording" | "assistant";

export interface UsageJob {
  key: JobKey;
  on: boolean;
  requests: number;
  tokens: number;
  useful: { times: number; of: number } | null;
}

export interface UsageMeter {
  used: number;
  limit: number | null;
}

export interface UsageKey {
  provider: string;
  model: string;
  free: boolean;
  today: UsageMeter;
  minute: UsageMeter;
  minute_tokens: UsageMeter;
  used_up: boolean;
  day_ends: string;
  others: { name: string; model: string; used: number; limit: number }[];
}

export interface UsageReport {
  range: UsageRange;
  connected: boolean;
  first_at: string | null;
  step: "hour" | "day";
  steps: string[];
  started: Record<StartedBy, number>;
  requests: { value: number; previous: number | null; spark: number[] };
  tokens: { sent: number; back: number; previous: number | null; spark: number[] };
  wait: { usual_ms: number | null; slow_ms: number | null; spark: (number | null)[] };
  failed: { value: number; previous: number | null; spark: number[] };
  cells: UsageCell[];
  rows: Record<Split, UsageRow[]>;
  failures: { outcome: Outcome; requests: number }[];
  jobs: UsageJob[];
  glossary_weekly: boolean;
  held_until: string | null;
  key: UsageKey | null;
  paid: { list_usd: number; month_usd: number; cap_cents: number };
}

export type Outcome = "ok" | "cut_off" | "rate_limited" | "day_used_up" | "no_answer" | "stopped" | "failed";

export interface LogStep {
  group: string;
  outcome: Outcome;
  took_ms: number | null;
  tokens: number;
  asked_for: string[] | null;
}

/** How many characters each part of a request came to. */
export type HeldParts = Record<"tools" | "instructions" | "earlier" | "read" | "question", number>;

export interface LogLine {
  id: number;
  at: string;
  until: string;
  group: string;
  name: string;
  label: string;
  slug: string | null;
  title: string | null;
  conversation: string | null;
  started_by: StartedBy;
  models: string[];
  requests: number;
  failed: number;
  sent: number;
  back: number;
  took_ms: number | null;
  /** Something that happens again and again, such as a save: `took_ms` is then one of them. */
  repeats: boolean;
  slow: boolean;
  outcome: Outcome;
  texts: number;
  texts_of: number;
  held: HeldParts | null;
  steps: LogStep[] | null;
}

export interface UsageLog {
  lines: LogLine[];
  more: boolean;
}

export type Went = "all" | "badly" | "slowly";

/** What the log is narrowed to. */
export interface LogFilter {
  range: UsageRange;
  who: StartedBy | null;
  went: Went;
  features: string[];
  model: string | null;
  /** A day of the owner's, `2026-12-23`. */
  day: string | null;
  /** When an hour of the chart starts. */
  hour: string | null;
  words: string;
}

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function fetchUsage(range: UsageRange, who: StartedBy | null, signal?: AbortSignal): Promise<UsageReport> {
  const params = new URLSearchParams({ range, tz: browserZone() });
  if (who) params.set("who", who);
  return (await authed(`/api/admin/ai/report?${params}`, { signal })).json();
}

const HOUR_MS = 3_600_000;

export async function fetchLog(filter: LogFilter, before?: string, signal?: AbortSignal): Promise<UsageLog> {
  const params = new URLSearchParams({ range: filter.range, went: filter.went, tz: browserZone() });
  if (filter.who) params.set("who", filter.who);
  if (filter.features.length > 0) params.set("features", filter.features.join(","));
  if (filter.model !== null) params.set("model", filter.model);
  if (filter.day) params.set("day", filter.day);
  if (filter.hour) {
    params.set("from", new Date(filter.hour).toISOString());
    params.set("until", new Date(Date.parse(filter.hour) + HOUR_MS).toISOString());
  }
  if (filter.words) params.set("q", filter.words);
  if (before) params.set("before", before);
  return (await authed(`/api/admin/ai/log?${params}`, { signal })).json();
}

/** Holds the jobs that run by themselves until the key's next day, or lets them go on. Resolves with when the hold ends. */
export const holdBackground = async (held: boolean): Promise<{ until: string | null }> =>
  (await authed("/api/admin/ai/background", { method: "PUT", body: JSON.stringify({ held }) })).json();

export interface KeyLimits {
  requests_per_minute: number | null;
  tokens_per_minute: number | null;
  requests_per_day: number | null;
}

/** The three numbers a key is limited by. The ranges are the server's. */
export const KEY_LIMIT_FIELDS: { name: keyof KeyLimits; label: string; min: number; max: number }[] = [
  { name: "requests_per_minute", label: "Requests a minute", min: 1, max: 1_000_000_000 },
  { name: "tokens_per_minute", label: "Tokens a minute", min: 1, max: 1_000_000_000 },
  { name: "requests_per_day", label: "Requests a day", min: 1, max: 1_000_000_000 },
];

/** What the owner typed, beside what counts while a field is empty. */
export interface LimitsView {
  chat: KeyLimits;
  embeddings: KeyLimits;
  chat_known: KeyLimits;
  embeddings_known: KeyLimits;
  chat_model: string;
  embeddings_model: string;
}

export const adminKeyLimits = async (): Promise<LimitsView> => (await authed("/api/admin/ai/limits")).json();

export const adminPutKeyLimits = (limits: Pick<LimitsView, "chat" | "embeddings">) =>
  authed("/api/admin/ai/limits", { method: "PUT", body: JSON.stringify(limits) });

// ── The page's address ───────────────────────────────────────────────────────

export interface UsageView extends LogFilter {
  view: "overview" | "log";
}

const WHO: readonly StartedBy[] = ["owner", "reader", "itself"];
const WENT: readonly Went[] = ["all", "badly", "slowly"];

const oneOf = <T extends string>(known: readonly T[], asked: string | null): T | null => known.find((value) => value === asked) ?? null;

/** What the address asks for. Links in insights and a reload land on the same view, so anything it does not know is left out. */
export function readView(params: URLSearchParams): UsageView {
  const day = params.get("day");
  const hour = params.get("hour");
  return {
    view: params.get("view") === "log" ? "log" : "overview",
    range: oneOf(USAGE_RANGES, params.get("range")) ?? "30d",
    who: oneOf(WHO, params.get("who")),
    went: oneOf(WENT, params.get("went")) ?? "all",
    features: (params.get("features") ?? "").split(",").filter(Boolean),
    model: params.get("model"),
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
    hour: hour && !Number.isNaN(Date.parse(hour)) ? hour : null,
    words: params.get("q") ?? "",
  };
}

/** The address of a view, with only what is not the default in it. */
export function viewHref(view: UsageView): string {
  const params = new URLSearchParams();
  if (view.view === "log") params.set("view", "log");
  if (view.range !== "30d") params.set("range", view.range);
  if (view.who) params.set("who", view.who);
  if (view.view === "log") {
    if (view.went !== "all") params.set("went", view.went);
    if (view.features.length > 0) params.set("features", view.features.join(","));
    if (view.model !== null) params.set("model", view.model);
    if (view.day) params.set("day", view.day);
    if (view.hour) params.set("hour", view.hour);
    if (view.words) params.set("q", view.words);
  }
  const query = params.toString();
  return `/admin/analytics/ai${query ? `?${query}` : ""}`;
}

/** The log with nothing taken away. */
export const WHOLE_LOG = { went: "all", features: [], model: null, day: null, hour: null, words: "" } satisfies Partial<LogFilter>;

// ── Words and figures ────────────────────────────────────────────────────────

/** `1,234`, `24K` or `1.2M`: exact while it is short, rounded once nobody reads the digits. */
export function countText(value: number): string {
  if (value >= 9_995_000) return `${Math.round(value / 1e6)}M`;
  if (value >= 999_500) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}K`;
  return Math.round(value).toLocaleString("en-US");
}

/** `380 ms`, `2.4 s` or `3 min`. */
export function waitText(ms: number | null): string {
  if (ms === null) return "–";
  if (ms < 995) return `${Math.round(ms)} ms`;
  if (ms < 119_950) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms / 60_000)} min`;
}

/** `▲ 18%` beside a figure; `null` when there is nothing to compare with. */
export function deltaText(value: number, previous: number | null): string | null {
  if (!previous) return null;
  const change = Math.round((value / previous - 1) * 100);
  return `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("en-US")}%`;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
export const requestsText = (count: number) => plural(count, "request");

/** Up to one decimal, without ending in `.0`: `4.6%`, `12%`. */
export function shareText(part: number, whole: number): string {
  if (whole === 0) return "0%";
  const share = (part / whole) * 100;
  return `${share > 0 && share < 10 ? share.toFixed(1).replace(/\.0$/, "") : Math.round(share)}%`;
}

export const WHO_WORDS: Record<StartedBy, string> = { owner: "You", reader: "Readers", itself: "By itself" };

const GROUP_COLOR: Record<string, string> = { assistant: "var(--vio)", search: "var(--fnc)", editor: "var(--acc)", readers: "var(--grn)" };
const WHO_COLOR: Record<string, string> = { owner: "var(--vio)", itself: "var(--fnc)", reader: "var(--grn)" };
const QUIET = "var(--dim)";

export const groupColor = (group: string) => GROUP_COLOR[group] ?? QUIET;

/** Each model keeps its colour whatever the page is narrowed to: vectors blue, the model in use violet, others in turn. */
function modelColors(models: string[], current: string | undefined): Map<string, string> {
  const spare = ["var(--acc)", "var(--grn)"];
  return new Map(
    [...models].sort().map((model) => {
      if (/embed|voyage/.test(model)) return [model, "var(--fnc)"];
      if (model === current) return [model, "var(--vio)"];
      return [model, model ? (spare.shift() ?? QUIET) : QUIET];
    }),
  );
}

export interface UsagePart extends UsageRow {
  color: string;
  /** What each bar of the chart holds of it. */
  steps: number[];
}

const SIDE: Record<Split, "group" | "model" | "who"> = { feature: "group", model: "model", who: "who" };

/** What the chart stacks and the table lists, most first. */
export function usageParts(report: UsageReport, split: Split, measure: Measure): UsagePart[] {
  const rows = report.rows[split];
  const models = split === "model" ? modelColors(rows.map((row) => row.key), report.key?.model) : null;
  const colorOf = (key: string) => (split === "feature" ? groupColor(key) : split === "who" ? (WHO_COLOR[key] ?? QUIET) : (models?.get(key) ?? QUIET));
  const steps = new Map(rows.map((row) => [row.key, report.steps.map(() => 0)]));
  for (const cell of report.cells) {
    const values = steps.get(cell[SIDE[split]]);
    if (values) values[cell.step] += measure === "tokens" ? cell.sent + cell.back : cell.requests;
  }
  return rows.map((row) => ({ ...row, color: colorOf(row.key), steps: steps.get(row.key) ?? [] })).sort((a, b) => b[measure] - a[measure] || a.name.localeCompare(b.name));
}

const STACK_ORDER = ["var(--vio)", "var(--fnc)", "var(--acc)", "var(--grn)", QUIET];

/** The segments of each bar from the bottom up. Colours always stack in the same order, and the quiet ones share a segment. */
export function stacks(parts: UsagePart[], steps: number): { color: string; value: number }[][] {
  return Array.from({ length: steps }, (_, step) =>
    STACK_ORDER.map((color) => ({ color, value: parts.filter((part) => part.color === color).reduce((sum, part) => sum + part.steps[step], 0) })).filter((segment) => segment.value > 0),
  );
}

/** The top of the axis: a round number the highest bar still fits under, whose half is round too. */
export function axisTop(highest: number): number {
  const unit = 10 ** Math.floor(Math.log10(Math.max(highest, 1)));
  return [1, 2, 4, 5, 6, 8, 10].map((step) => step * unit).find((top) => top >= highest) ?? highest;
}

/** `14:00` for an hour, `23 Dec` for a day. */
export const stepText = (at: string, step: UsageReport["step"]) => (step === "hour" ? formatTime(at, { local: true }) : formatDay(at, { local: true }));

/** The part of the log a bar stands for. */
export const stepFilter = (at: string, step: UsageReport["step"]): Partial<LogFilter> => (step === "hour" ? { hour: at } : { day: dayKey(at, true) });

const PROVIDER: Record<string, string> = { gemini: "Google", openai: "OpenAI", anthropic: "Anthropic" };
export const providerName = (provider: string) => PROVIDER[provider] ?? "The model’s server";

const KEY_NAME: Record<string, string> = { gemini: "Gemini", openai: "OpenAI", anthropic: "Anthropic" };
export const keyTitle = (key: UsageKey) => {
  const name = KEY_NAME[key.provider];
  return `${key.free ? "Free " : ""}${name ? `${name} key` : key.free ? "key" : "Key"}`;
};

/** Who answered, by what the model is called. */
function companyOf(models: string[]): string {
  if (models.some((model) => /gemini|gemma/.test(model))) return "Google";
  if (models.some((model) => /gpt|^o\d|text-embedding/.test(model))) return "OpenAI";
  if (models.some((model) => /claude/.test(model))) return "Anthropic";
  return "The model’s server";
}

/** The reasons under "Didn’t work". */
export const FAILURE_WORDS: Record<Outcome, string> = {
  rate_limited: "Too many in one minute",
  no_answer: "No answer in time",
  day_used_up: "Day used up",
  cut_off: "Answer cut off",
  failed: "An error came back",
  stopped: "Stopped",
  ok: "Worked",
};

export type ResultTone = "good" | "soft" | "bad" | "quiet";

/** How a line ended, in a word or two, and how much it matters. */
export function resultOf(line: Pick<LogLine, "outcome" | "slow">): { word: string; tone: ResultTone } {
  switch (line.outcome) {
    case "ok":
      return line.slow ? { word: "Slow", tone: "soft" } : { word: "Worked", tone: "good" };
    case "cut_off":
      return { word: "Cut off", tone: "soft" };
    case "stopped":
      return { word: "Stopped", tone: "quiet" };
    case "rate_limited":
      return { word: "Too fast", tone: "bad" };
    case "day_used_up":
      return { word: "Day used up", tone: "bad" };
    case "no_answer":
      return { word: "No answer", tone: "bad" };
    case "failed":
      return { word: "Failed", tone: "bad" };
  }
}

/** What a result that is not a good one means, and `null` for one that needs no explaining. */
export function whyText(line: LogLine): string | null {
  const company = companyOf(line.models);
  switch (line.outcome) {
    case "rate_limited":
      return `${company} takes only so many requests a minute from this key and this was one too many. A minute later it works again.`;
    case "day_used_up":
      return "The key’s requests for the day were used up. They start again with the key’s next day.";
    case "no_answer":
      return `${company} did not answer in time.`;
    case "cut_off":
      return "The answer was longer than one request may be, so it ends early.";
    case "failed":
      return `${company} answered with an error.`;
    case "stopped":
      return "It was stopped before the answer was complete.";
    case "ok":
      if (line.failed > 0) return `${line.failed} of its ${requestsText(line.requests)} did not work at first. It was asked again and then it did.`;
      return null;
  }
}

/** What happened, with the post it was about: “Saved “Raft, drawn””, “Rewrite in “Raft, drawn””. */
export function lineTitle(line: Pick<LogLine, "label" | "title">): string {
  const { label, title } = line;
  if (!title) return label;
  if (label === "Saved") return `Saved “${title}”`;
  if (label.startsWith("Question")) return `Question about “${title}”`;
  return `${label} in “${title}”`;
}

/** `40 min`, `3 h`: how long the saves of one line went on for. */
function spanText(from: string, until: string): string {
  const minutes = Math.max(1, Math.round((Date.parse(until) - Date.parse(from)) / 60_000));
  return minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

/** What the line adds to its feature: how often, or how many requests one answer took. */
export function lineNote(line: LogLine): string {
  if (line.repeats) return `${plural(line.requests, "time")} in ${spanText(line.at, line.until)}`;
  if (line.started_by === "reader") return "Asked by a reader";
  if (line.failed > 0 && line.requests > 1) return `${line.failed} of ${requestsText(line.requests)} failed`;
  return requestsText(line.requests);
}

/** What set it going, for the detail panel. */
export function starterText(line: Pick<LogLine, "started_by" | "label">): string {
  if (line.started_by === "owner") return "You";
  if (line.started_by === "reader") return "A reader";
  return line.label.startsWith("Saved") ? "Saving a post" : "The clock";
}

/** The same words sent again and again, in a sentence; `null` when each request had something new, or that is not known. */
export function sameTextNote(line: Pick<LogLine, "texts" | "texts_of">): string | null {
  const again = line.texts_of - line.texts;
  if (line.texts_of < 2 || again <= 0) return null;
  return `The text was new in ${line.texts} of the ${line.texts_of}. The other ${again} sent the same words again.`;
}

export const HELD_PARTS: readonly { key: keyof HeldParts; label: string; color: string }[] = [
  { key: "tools", label: "Tools it may use", color: "var(--vio)" },
  { key: "instructions", label: "Its instructions", color: "var(--fnc)" },
  { key: "earlier", label: "Earlier in the conversation", color: "var(--acc)" },
  { key: "read", label: "What it read", color: "var(--grn)" },
  { key: "question", label: "Your question", color: "var(--dim)" },
];

/** A tool's work without what it was about, which the log does not keep. */
function toolWords(tool: string): string {
  if (tool === "docs.get" || tool === "docs.rendered") return "Read a post";
  return stepLabel({ id: "", tool, args: {} }).replace(/ (for|in|about|to|of|on)$/, "");
}

/** One step of an answer in words: what it decided to do next, or what went wrong. */
export function stepWords(step: LogStep): string {
  if (step.outcome !== "ok" && step.outcome !== "stopped") return FAILURE_WORDS[step.outcome];
  if (step.group === "search") return "Compared meanings";
  const tools = [...new Set((step.asked_for ?? []).map(toolWords))];
  if (tools.length === 0) return "Wrote the answer";
  const [first, second] = tools;
  if (!second) return first;
  return tools.length > 2 ? `${first}, and ${tools.length - 1} more` : `${first}, then ${second[0].toLowerCase()}${second.slice(1)}`;
}

/** The heading over a day's lines. */
export function dayHeading(at: string, now: Date): string {
  const day = dayKey(at, true);
  if (day === dayKey(now, true)) return "Today";
  if (day === dayKey(new Date(now.getTime() - 24 * HOUR_MS), true)) return "Yesterday";
  return formatDay(at, { local: true, weekday: "short", year: "auto", now });
}
