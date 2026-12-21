import { authed } from "./client";

/**
 * The site health board (board 33, M354): what needs care across the published site. The server decides what is a finding
 * (`domain::site_health`); this file turns its answer into the board's rows and keeps the owner's ignores.
 */
export type Check = "broken_links" | "missing_alt" | "series_gap" | "untouched" | "no_cover" | "no_backlinks";
export type Severity = "error" | "warning" | "info";

export interface HealthItem {
  slug: string;
  title: string;
  count?: number;
  months_untouched?: number;
  missing_parts?: number[];
  link_from?: { slug: string; title: string }[];
}

export interface Finding {
  check: Check;
  severity: Severity;
  items: HealthItem[];
  ignored: HealthItem[];
}

export interface HealthSettings {
  untouched_months: number;
  ignored: { check: Check; slug: string }[];
}

export interface HealthBoard {
  findings: Finding[];
  settings: HealthSettings;
  links_checked_at: string | null;
}

export const fetchHealthBoard = async (): Promise<HealthBoard> => (await authed("/api/admin/site-health")).json();

export const saveHealthSettings = (settings: HealthSettings) =>
  authed("/api/admin/site-health/settings", { method: "PUT", body: JSON.stringify(settings) });

/** The thresholds the owner can pick for "untouched"; 12 months is the default. */
export const UNTOUCHED_CHOICES = [3, 6, 12, 18, 24, 36] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The button on a row, in the board's words. */
const ACTION: Record<Check, string> = {
  broken_links: "Fix",
  missing_alt: "Suggest",
  series_gap: "Open",
  untouched: "Review",
  no_cover: "Add cover",
  no_backlinks: "Link",
};

export interface HealthRow {
  check: Check;
  severity: Severity;
  title: string;
  meta: string;
  action: string;
  /** The row's ✦ button hands the batch to the assistant instead of opening the list. */
  suggests: boolean;
  items: HealthItem[];
  ignoredCount: number;
}

function rowTitle(check: Check, months: number): string {
  switch (check) {
    case "broken_links":
      return "Broken links";
    case "missing_alt":
      return "Missing alt text";
    case "series_gap":
      return "Series gap";
    case "untouched":
      return `Untouched for ${months === 12 ? "12 months" : plural(months, "month")}`;
    case "no_cover":
      return "No cover";
    case "no_backlinks":
      return "No backlinks";
  }
}

function rowMeta(finding: Finding): string {
  const { items } = finding;
  const total = items.reduce((sum, item) => sum + (item.count ?? 0), 0);
  switch (finding.check) {
    case "broken_links":
      return `${total} in ${plural(items.length, "post")}`;
    case "missing_alt":
      return plural(total, "image");
    case "series_gap": {
      if (items.length > 1) return `${items.length} series`;
      const missing = items[0].missing_parts ?? [];
      return `${missing.length === 1 ? "Part" : "Parts"} ${missing.join(", ")} missing`;
    }
    default:
      return plural(items.length, "post");
  }
}

/** One row per check that found something, worst first; rows with nothing in them are left out. */
export function boardRows(findings: Finding[], settings: HealthSettings): HealthRow[] {
  return findings
    .filter((finding) => finding.items.length > 0)
    .map((finding) => ({
      check: finding.check,
      severity: finding.severity,
      title: rowTitle(finding.check, settings.untouched_months),
      meta: rowMeta(finding),
      action: ACTION[finding.check],
      suggests: finding.check === "missing_alt",
      items: finding.items,
      ignoredCount: finding.ignored.length,
    }));
}

/** What a listed page adds after its title: how old, how many, which part. */
export function itemNote(check: Check, item: HealthItem): string {
  switch (check) {
    case "untouched":
      return `${plural(item.months_untouched ?? 0, "month")} ago`;
    case "broken_links":
      return plural(item.count ?? 0, "dead link");
    case "missing_alt":
      return plural(item.count ?? 0, "image");
    case "series_gap":
      return `${(item.missing_parts ?? []).length === 1 ? "Part" : "Parts"} ${(item.missing_parts ?? []).join(", ")} not published`;
    default:
      return "";
  }
}

const sameFinding = (check: Check, slug: string) => (entry: { check: Check; slug: string }) => entry.check === check && entry.slug === slug;

/** The settings with one finding ignored (or taken off the ignore list). Idempotent. */
export function withIgnore(settings: HealthSettings, check: Check, slug: string, ignore: boolean): HealthSettings {
  const rest = settings.ignored.filter((entry) => !sameFinding(check, slug)(entry));
  return { ...settings, ignored: ignore ? [...rest, { check, slug }] : rest };
}

/** The board as it reads once `slug` is ignored or restored, so the row answers before the server does. */
export function moveFinding(findings: Finding[], check: Check, slug: string, ignore: boolean): Finding[] {
  return findings.map((finding) => {
    if (finding.check !== check) return finding;
    const from = ignore ? finding.items : finding.ignored;
    const moved = from.find((item) => item.slug === slug);
    if (!moved) return finding;
    const left = from.filter((item) => item.slug !== slug);
    return ignore ? { ...finding, items: left, ignored: [...finding.ignored, moved] } : { ...finding, ignored: left, items: [...finding.items, moved] };
  });
}

/** Rows the owner has to ask for: a post that stands alone is not a fault. */
export const quietRows = (rows: HealthRow[]) => rows.filter((row) => row.severity === "info");
export const loudRows = (rows: HealthRow[]) => rows.filter((row) => row.severity !== "info");

/**
 * What ✦ Suggest asks the assistant: fix these, one proposal per page, so the changes arrive in the Inbox deck (M279) to be
 * answered one card at a time. It names pages by slug and leaves out what the owner ignored.
 */
export function suggestPrompt(rows: HealthRow[]): string {
  const lines = rows.map((row) => {
    const pages = row.items.map((item) => `${item.slug} (${itemNote(row.check, item) || item.title})`).join(", ");
    return `- ${row.title}: ${pages}`;
  });
  return [
    "These things on the site need care. Propose a fix for each page as its own change for me to approve, and change nothing until I do.",
    ...lines,
  ].join("\n");
}
