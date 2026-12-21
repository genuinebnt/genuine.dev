import { authed } from "./client";

/** One number or name an insight rests on, with the question that produced it. */
export type InsightFact = { name: string; value: string | number | Array<string | number>; source: string };

export type AgentInsight = {
  key: string;
  detector: string;
  severity: "note" | "warn" | "act";
  /** `new` the first time it is shown. */
  state: string;
  headline: string;
  body: string;
  action: { label: string; href: string } | null;
  /** A question for the assistant, drafted from the facts; it opens in the panel and is sent only when the owner sends it. */
  ask: { label: string; prompt: string } | null;
  /** What the card is about: a post, a day, a page. Surfaces use it to place the card. */
  subject: { kind: string; id: string };
  /** True when a model reworded the sentence; the numbers were checked against `facts`. */
  phrased: boolean;
  facts: InsightFact[];
};

export type AgentInsights = {
  insights: AgentInsight[];
  /** Why the list is empty: too little history to judge, or nothing worth saying. */
  quiet: "not_enough_data" | "nothing" | null;
};

export const adminInsights = async (surface: string): Promise<AgentInsights> =>
  (await authed(`/api/admin/insights?surface=${encodeURIComponent(surface)}`)).json();

/** Runs the checks now and returns the fresh list. */
export const refreshInsights = async (surface: string): Promise<AgentInsights> =>
  (await authed(`/api/admin/insights/refresh?surface=${encodeURIComponent(surface)}`, { method: "POST" })).json();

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
};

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

