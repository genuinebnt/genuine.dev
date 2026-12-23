import { authed } from "./client";
import { alertTone, type DrillStatus } from "./restoreDrills";

/**
 * The site health board (board 33, M354): what needs care across the published site. The server decides what is a finding
 * (`domain::site_health`); this file turns its answer into the board's rows and keeps the owner's ignores.
 */
export type Check =
  | "broken_links"
  | "unreachable_links"
  | "old_versions"
  | "missing_alt"
  | "not_in_search"
  | "series_gap"
  | "untouched"
  | "no_cover"
  | "no_backlinks";
export type Severity = "error" | "warning" | "info";

export interface HealthItem {
  slug: string;
  title: string;
  count?: number;
  months_untouched?: number;
  missing_parts?: number[];
  link_from?: { slug: string; title: string }[];
  views_30d?: number;
  /** What was found on the page: each dead link with its answer, each old version with the newest. */
  details?: { text: string; url?: string }[];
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
  /** Whether the backups are fresh and a restore drill has proven them. */
  backups: DrillStatus;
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
  unreachable_links: "Review",
  old_versions: "Review",
  missing_alt: "Suggest",
  not_in_search: "Review",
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
    case "unreachable_links":
      return "Links that did not answer";
    case "old_versions":
      return "Old crate versions";
    case "missing_alt":
      return "Missing alt text";
    case "not_in_search":
      return "Missing from search";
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
    case "unreachable_links":
    case "old_versions":
      return `${total} in ${plural(items.length, "page")}`;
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

const detailText = (detail: { text: string; url?: string }) => (detail.url ? `${detail.url} ${detail.text}` : detail.text);

/** What a listed page adds after its title: how old, how many, which part. */
export function itemNote(check: Check, item: HealthItem): string {
  switch (check) {
    case "untouched":
      return `${plural(item.months_untouched ?? 0, "month")} ago, ${item.views_30d ? `${plural(item.views_30d, "view")} last month` : "not read last month"}`;
    case "broken_links":
      return plural(item.count ?? 0, "dead link");
    case "unreachable_links":
      return plural(item.count ?? 0, "link");
    case "old_versions":
      return plural(item.count ?? 0, "crate");
    case "not_in_search":
      return "Open it and save it. A page with no words has nothing to find.";
    case "missing_alt":
      return plural(item.count ?? 0, "image");
    case "no_cover":
      return "Its picture is gone from the server";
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

/** The backups, when they are not proven: the one finding about the site and not a page, so it cannot be ignored. */
export interface BackupsRow {
  severity: Severity;
  title: string;
  reason: string;
}

export function backupsRow(backups: DrillStatus): BackupsRow | null {
  const tone = alertTone(backups.alert);
  if (tone === "ok") return null;
  return {
    severity: tone === "bad" ? "error" : tone === "warn" ? "warning" : "info",
    title: backups.alert === "never_proven" ? "Backups have not been proven yet" : "Backups need attention",
    reason: backups.reason,
  };
}

/** Rows the owner has to ask for: a post that stands alone is not a fault. */
export const quietRows = (rows: HealthRow[]) => rows.filter((row) => row.severity === "info");
export const loudRows = (rows: HealthRow[]) => rows.filter((row) => row.severity !== "info");

/**
 * What ✦ Suggest asks the assistant: fix these, one proposal per page, so the changes arrive in the Inbox deck (M279) to be
 * answered one card at a time. It names pages by slug and leaves out what the owner ignored.
 */
export function suggestPrompt(rows: HealthRow[]): string {
  // A page is put back in search by saving it, which is not a change to its words.
  const lines = rows.filter((row) => row.check !== "not_in_search").map((row) => {
    const pages = row.items.map((item) => `${item.slug} (${item.details?.map(detailText).join("; ") || itemNote(row.check, item) || item.title})`).join(", ");
    return `- ${row.title}: ${pages}`;
  });
  return [
    "These things on the site need care. Propose a fix for each page as its own change for me to approve, and change nothing until I do.",
    ...lines,
  ].join("\n");
}

/** How many things one check found, over every page it names. */
export function checkTotal(board: HealthBoard, check: Check): number {
  const items = board.findings.find((finding) => finding.check === check)?.items ?? [];
  return items.reduce((sum, item) => sum + (item.count ?? 1), 0);
}

export const healthHref = (check?: Check) => (check ? `/admin/health?open=${check}` : "/admin/health");
