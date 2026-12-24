import { authed } from "./client";

/** One number or name an insight rests on, with the question that produced it. */
export type InsightFact = { name: string; value: string | number | Array<string | number>; source: string };

export type AgentInsight = {
  key: string;
  detector: string;
  /** `calm` is only good to know: it takes a place that no finding needs. */
  severity: "calm" | "note" | "warn" | "act";
  /** `new` the first time it is shown. */
  state: string;
  headline: string;
  body: string;
  action: { label: string; href: string } | null;
  /** A question for the assistant, drafted from the facts; it opens in the panel and is sent only when the owner sends it. */
  ask: { label: string; prompt: string } | null;
  /** What the card is about: a post, a day, a page. Surfaces use it to place the card. */
  subject: InsightSubject;
  /** True when a model reworded the sentence; the numbers were checked against `facts`. */
  phrased: boolean;
  facts: InsightFact[];
};

export type AgentInsights = {
  insights: AgentInsight[];
  /** How many more wait behind these: as many can be set aside before a place would stay empty. */
  spare: number;
  /** Why the list is empty: too little history to judge, or nothing worth saying. */
  quiet: "not_enough_data" | "nothing" | null;
  /** The browser zone the times are written in; null while Settings names one. */
  browser_zone: string | null;
};

const thisZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Whether times written for `answer` read right in this browser, which is what a page drawn on the server cannot know. */
export const writtenForHere = (answer: AgentInsights) => answer.browser_zone === null || answer.browser_zone === thisZone();

/** The query that lists one surface's insights, narrowed to what they are about when a subject is given. */
export function insightsQuery(surface: string, subject?: InsightSubject): string {
  const params = new URLSearchParams({ surface });
  if (subject) {
    params.set("subject_kind", subject.kind);
    params.set("subject_id", subject.id);
  }
  return params.toString();
}

/** The list's query as this browser asks it: with its zone, which times are written in while Settings names none. */
function fromThisBrowser(surface: string, subject?: InsightSubject): string {
  return `${insightsQuery(surface, subject)}&${new URLSearchParams({ tz: thisZone() })}`;
}

export type InsightSubject = { kind: string; id: string };

export const adminInsights = async (surface: string, subject?: InsightSubject): Promise<AgentInsights> =>
  (await authed(`/api/admin/insights?${fromThisBrowser(surface, subject)}`)).json();

/** Runs the checks now and returns the fresh list. */
export const refreshInsights = async (surface: string, subject?: InsightSubject): Promise<AgentInsights> =>
  (await authed(`/api/admin/insights/refresh?${fromThisBrowser(surface, subject)}`, { method: "POST" })).json();

/** Tells the engine the card was shown, which is what the acted-on rate is measured against. */
export const seenInsight = (key: string) =>
  authed(`/api/admin/insights/${key}/state`, { method: "POST", body: JSON.stringify({ state: "seen" }) });

export const snoozeInsight = (key: string, days = 14) =>
  authed(`/api/admin/insights/${key}/state`, { method: "POST", body: JSON.stringify({ state: "snoozed", snooze_days: days }) });

export const dismissInsight = (key: string) =>
  authed(`/api/admin/insights/${key}/state`, { method: "POST", body: JSON.stringify({ state: "dismissed" }) });

/** Tells the engine the owner took the card's action, which is what the acted-on rate counts. */
export const actedOnInsight = (key: string) =>
  authed(`/api/admin/insights/${key}/state`, { method: "POST", body: JSON.stringify({ state: "acted" }) });

/**
 * Whether a card's link only leads to the page at `pathname`, where the card is already shown. A link that also picks
 * something on that page (a day, an open row) still does something, so it stays.
 */
export const leadsHere = (href: string, pathname: string | null) => href === pathname;

/** The label a detector's card carries above its headline. */
export const DETECTOR_LABELS: Record<string, string> = {
  stale_draft: "Stale draft",
  ready_draft: "Ready to schedule",
  missing_summary: "Missing summary",
  missing_cover: "Missing cover",
  missing_alt: "Missing alt text",
  orphan_post: "Orphan post",
  publishing_gap: "Publishing gap",
  backup_age: "Backup",
  ai_spend: "AI spend",
  traffic_spike: "Traffic spike",
  traffic_drop: "Traffic drop",
  post_decay: "Fading post",
  new_referrer: "New source",
  best_slot: "Best time to publish",
  series_dropoff: "Series drop-off",
  scroll_dropoff: "Where readers leave",
  empty_searches: "Searches with no result",
  missing_pages: "Dead address",
  isolated_pages: "Isolated pages",
  dead_end_hub: "Dead-end page",
  unbridged_clusters: "Unbridged topics",
  overlapping_posts: "Overlapping posts",
  dead_link: "Dead link",
  outdated_version: "Outdated version",
  long_paragraph: "Long paragraph",
  heading_jump: "Heading jump",
  nearly_done: "Nearly done",
  restore_drill: "Restore drill",
  disk_space: "Disk space",
  failed_deploy: "Failed deploy",
  error_spike: "Error spike",
  pending_migration: "Pending migration",
  assistant_data: "Assistant data",
  reader_questions: "Reader questions",
  subscriber_growth: "Subscribers",
  ai_cost_focus: "AI cost",
  ai_model_gone: "Retired model",
  ai_day_runs_out: "AI limit",
  ai_same_text: "Repeated AI request",
  ai_idle_job: "Idle AI job",
  memories_waiting: "Memories waiting",
  run_failures: "Assistant failures",
  failure_clusters: "Runs that fail the same way",
  calendar_gap: "Calendar gap",
  email_clash: "Email clash",
  contradicting_claims: "Different figures",
  draft_in_hand: "Draft in hand",
  next_out: "Next out",
  still_read: "Still read",
  read_to_end: "Read to the end",
  views_rising: "Views",
  newest_post: "Newest post",
  reading_in_all: "In all",
  longest_post: "Longest post",
  first_post: "First post",
  next_post: "Next post",
};

/** What part of the site a health card is about: the word and the icon it carries on the admin home. */
export type HealthArea = "Backup" | "Server" | "Deploy" | "AI" | "Assistant" | "Speed" | "Content";

const HEALTH_AREAS: Record<string, HealthArea> = {
  backup_age: "Backup",
  restore_drill: "Backup",
  disk_space: "Server",
  error_spike: "Server",
  failed_deploy: "Deploy",
  pending_migration: "Deploy",
  ai_spend: "AI",
  ai_cost_focus: "AI",
  ai_model_gone: "AI",
  ai_day_runs_out: "AI",
  ai_same_text: "AI",
  ai_idle_job: "AI",
  memories_waiting: "Assistant",
  run_failures: "Assistant",
  failure_clusters: "Assistant",
  assistant_data: "Assistant",
};

export function healthArea(detector: string): HealthArea {
  return HEALTH_AREAS[detector] ?? (detector.startsWith("speed_") ? "Speed" : "Content");
}

const CARD_MIN_WIDTH = 300;
const MOST_IN_A_ROW = 4;

/** How `count` health cards share a row `width` wide: how many stand in it, and how many wait behind the square at its end. */
export function healthRow(count: number, width: number): { shown: number; waiting: number } {
  const places = Math.min(MOST_IN_A_ROW, Math.max(1, Math.floor(width / CARD_MIN_WIDTH)));
  const shown = count <= places ? count : Math.max(1, places - 1);
  return { shown, waiting: count - shown };
}

/** What marks a card that fills a free place apart from a finding, wherever one is shown. */
export const GOOD_TO_KNOW = "Good to know";

/** What the checks watch, in the order Settings → Insights lists them. */
const DETECTOR_GROUPS: { title: string; ids: string[] }[] = [
  {
    title: "Posts and drafts",
    ids: ["stale_draft", "ready_draft", "nearly_done", "missing_summary", "missing_cover", "missing_alt", "long_paragraph", "heading_jump", "dead_link", "outdated_version", "overlapping_posts", "contradicting_claims"],
  },
  { title: "Publishing", ids: ["publishing_gap", "calendar_gap", "best_slot", "email_clash"] },
  {
    title: "Readers",
    ids: ["traffic_spike", "traffic_drop", "post_decay", "new_referrer", "series_dropoff", "scroll_dropoff", "empty_searches", "reader_questions", "subscriber_growth"],
  },
  { title: "Links between pages", ids: ["orphan_post", "isolated_pages", "dead_end_hub", "unbridged_clusters", "missing_pages"] },
  { title: "Site and server", ids: ["backup_age", "restore_drill", "disk_space", "failed_deploy", "error_spike", "pending_migration"] },
  { title: "The assistant", ids: ["ai_spend", "ai_cost_focus", "ai_model_gone", "ai_day_runs_out", "ai_same_text", "ai_idle_job", "memories_waiting", "run_failures", "failure_clusters", "assistant_data"] },
  {
    title: GOOD_TO_KNOW,
    ids: ["draft_in_hand", "next_out", "still_read", "read_to_end", "views_rising", "newest_post", "reading_in_all", "longest_post", "first_post", "next_post"],
  },
];

/** The checks by what they watch, each group in its own order; one the page has no group for yet comes last, under "Other". */
export function detectorGroups<T extends { id: string }>(checks: readonly T[]): { title: string; checks: T[] }[] {
  const grouped = DETECTOR_GROUPS.map(({ title, ids }) => ({ title, checks: ids.flatMap((id) => checks.find((check) => check.id === id) ?? []) }));
  const known = new Set(DETECTOR_GROUPS.flatMap((group) => group.ids));
  return [...grouped, { title: "Other", checks: checks.filter((check) => !known.has(check.id)) }].filter((group) => group.checks.length > 0);
}

export function detectorLabel(detector: string): string {
  return DETECTOR_LABELS[detector] ?? detector.replace(/_/g, " ");
}

/** A fact's value as the "Why" side shows it: numbers get thousands separators, lists are joined. */
export function factValue(value: InsightFact["value"]): string {
  if (Array.isArray(value)) return value.map(factValue).join(", ");
  return typeof value === "number" ? value.toLocaleString("en-US") : value;
}

/** "just now", "6 min ago", "2 h ago": how stale the list on screen is. */
export function updatedAgo(thenMs: number, nowMs: number): string {
  const minutes = Math.max(0, Math.floor((nowMs - thenMs) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
}

/** One check on Settings → Insights: whether it runs, and how often its cards were acted on. */
export type DetectorPref = {
  id: string;
  describes: string;
  enabled: boolean;
  shown: number;
  acted: number;
  /** Cards the owner dismissed in the same 30 days; most of them dismissed also earns the switch-off offer. */
  dismissed: number;
  /** The share acted on, once enough cards were shown to say. */
  acted_on_rate: number | null;
  /** True when the rate is low enough that switching the check off is worth offering. */
  suggest_off: boolean;
};

export const adminInsightPrefs = async (): Promise<DetectorPref[]> => (await authed("/api/admin/insights/prefs")).json();

export const setInsightPref = (detector: string, enabled: boolean) =>
  authed(`/api/admin/insights/prefs/${detector}`, { method: "PUT", body: JSON.stringify({ enabled }) });

/** "Acted on 3 of 4" once cards were shown, else what is known. */
export function actedText(pref: Pick<DetectorPref, "shown" | "acted">): string {
  if (pref.shown === 0) return "Not shown yet";
  return `Acted on ${pref.acted} of ${pref.shown}`;
}

/** The step of a day-named insight among the chart's points, or null. `days` are the points' ISO days, oldest first. */
export function markedSteps(insights: AgentInsight[], days: string[]): number[] {
  return insights
    .filter((insight) => insight.subject.kind === "day")
    .map((insight) => days.findIndex((day) => day.slice(0, 10) === insight.subject.id))
    .filter((step) => step >= 0);
}


/** Which checks a Settings page shows as its banner: the ones whose finding the page itself is the place to fix. */
export const SETTINGS_BANNER_DETECTORS: Record<string, readonly string[]> = {
  backup: ["backup_age", "restore_drill"],
  deploy: ["failed_deploy", "pending_migration"],
  site: ["disk_space", "error_spike"],
};

/** The findings a Settings section shows as its banner, worst first; the engine already ranks them, so the first is kept. */
export function bannerFor(section: string, insights: AgentInsight[]): AgentInsight | null {
  const detectors = SETTINGS_BANNER_DETECTORS[section] ?? [];
  return insights.find((insight) => detectors.includes(insight.detector)) ?? null;
}

/** The colour variable a ring takes for each severity, matching the cards. */
const RING_COLOUR: Record<AgentInsight["severity"], string> = { calm: "var(--vio)", note: "var(--acc)", warn: "var(--warn)", act: "var(--bad)" };
const SEVERITY_ORDER: AgentInsight["severity"][] = ["calm", "note", "warn", "act"];

/** The pages the Graph rings (slug to colour variable): every slug named in a finding's `ring` fact, the worst severity winning. */
export function ringsOf(insights: AgentInsight[]): Map<string, string> {
  const worst = new Map<string, AgentInsight["severity"]>();
  for (const insight of insights) {
    const ring = insight.facts.find((fact) => fact.name === "ring")?.value;
    if (!Array.isArray(ring)) continue;
    for (const slug of ring.map(String)) {
      const seen = worst.get(slug);
      if (!seen || SEVERITY_ORDER.indexOf(insight.severity) > SEVERITY_ORDER.indexOf(seen)) worst.set(slug, insight.severity);
    }
  }
  return new Map([...worst].map(([slug, severity]) => [slug, RING_COLOUR[severity]]));
}

/** A headline as the first sentence of a line: headlines stand alone on a card, so they carry no full stop of their own. */
export const headlineSentence = (headline: string) => (/[.?!…]$/.test(headline) ? headline : `${headline}.`);
