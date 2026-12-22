import { CARD_QUOTE_MAX, type SocialSettings } from "../socialCard";
import { authed } from "./client";
import { alertTone, type DrillStatus } from "./restoreDrills";
import { weekdayName } from "../dates";

// ── Review links (/api/admin/docs/{slug}/review-links, /api/admin/review-links/…) ──

export const REVIEW_EXPIRIES = ["1d", "7d", "30d"] as const;
export type ReviewExpiry = (typeof REVIEW_EXPIRIES)[number];
export type ReviewAccess = "read" | "comment";
export type ReviewLinkState = "open" | "expired" | "revoked";

export interface ReviewLink {
  token: string;
  access: ReviewAccess;
  state: ReviewLinkState;
  expires_at: string;
  created_at: string;
  /** Reviewer comments only; the owner's replies are not counted. */
  comments: number;
  unresolved: number;
  /** How many times reviewers opened the link. */
  views: number;
}

export interface ReviewComment {
  id: string;
  /** The quoted passage; empty for a comment on the whole draft. */
  anchor: string;
  body: string;
  author: string;
  from_owner: boolean;
  resolved: boolean;
  created_at: string;
}

export const listReviewLinks = async (slug: string): Promise<ReviewLink[]> =>
  (await authed(`/api/admin/docs/${slug}/review-links`)).json();

export const createReviewLink = async (
  slug: string,
  expires: ReviewExpiry,
  access: ReviewAccess,
): Promise<ReviewLink> =>
  (
    await authed(`/api/admin/docs/${slug}/review-links`, {
      method: "POST",
      body: JSON.stringify({ expires, access }),
    })
  ).json();

export async function revokeReviewLink(token: string): Promise<void> {
  await authed(`/api/admin/review-links/${token}`, { method: "DELETE" });
}

export const reviewLinkComments = async (token: string): Promise<ReviewComment[]> =>
  (await authed(`/api/admin/review-links/${token}/comments`)).json();

export const replyOnReviewLink = async (token: string, anchor: string, body: string): Promise<ReviewComment> =>
  (
    await authed(`/api/admin/review-links/${token}/comments`, {
      method: "POST",
      body: JSON.stringify({ anchor, body }),
    })
  ).json();

export async function setReviewCommentResolved(id: string, resolved: boolean): Promise<void> {
  await authed(`/api/admin/review-comments/${id}/resolved`, {
    method: "PUT",
    body: JSON.stringify({ resolved }),
  });
}

/** The address a reviewer opens, on the site's own origin. */
export function reviewUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/r/${token}`;
}

/** The links the card shows, newest first: every one a reviewer can still open, and closed ones whose comments wait for an answer. */
export function linksToShow(links: ReviewLink[]): ReviewLink[] {
  return links.filter((link) => link.state === "open" || link.unresolved > 0);
}

// ── Writing goals (/api/admin/writing/goal, /api/admin/writing/stats) ─────────

export type WeekMark = "published" | "drafted" | "missed" | "current";

export interface WritingStats {
  posts_per_month: number;
  published_this_month: number;
  streak_months: number;
  words_30d: number;
  next_slot: { date: string; hour: number } | null;
  /** Oldest first; the last is the week running now. */
  weeks: WeekMark[];
}

export const writingStats = async (): Promise<WritingStats> =>
  (await authed("/api/admin/writing/stats")).json();

export async function saveWritingGoal(postsPerMonth: number): Promise<void> {
  await authed("/api/admin/writing/goal", {
    method: "PUT",
    body: JSON.stringify({ posts_per_month: postsPerMonth }),
  });
}

const NUMBER_WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** The card's heading: "Two posts a month, kept honest." */
export function goalHeading(postsPerMonth: number): string {
  const count = NUMBER_WORDS[postsPerMonth] ?? String(postsPerMonth);
  return `${count} post${postsPerMonth === 1 ? "" : "s"} a month, kept honest.`;
}

/** "9.8k" from 9_812; small counts as they are. */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  const thousands = n / 1000;
  return `${thousands >= 100 ? Math.round(thousands) : Math.round(thousands * 10) / 10}k`;
}

/** "next slot Tue", or "next slot today", from the stats' UTC date. */
export function nextSlotLabel(slot: WritingStats["next_slot"], today: Date): string | null {
  if (!slot) return null;
  const todayKey = today.toISOString().slice(0, 10);
  if (slot.date === todayKey) return "next slot today";
  return `next slot ${weekdayName(new Date(`${slot.date}T00:00:00Z`).getUTCDay())}`;
}

// ── Content health (/api/admin/health) ───────────────────────────────────────

export type DocRef = { slug: string; title: string };

export interface HealthReport {
  broken_links: { url: string; status: number; docs: DocRef[] }[];
  unreachable_links: { url: string; state: "timeout" | "unreachable" | "refused"; docs: DocRef[] }[];
  outdated_crates: { name: string; pinned: string[]; latest: string; docs: DocRef[] }[];
  orphans: (DocRef & { link_from: DocRef[] })[];
  stale: (DocRef & { updated_at: string; views_30d: number })[];
  images_without_alt: (DocRef & { images: number })[];
  /** The owner's "untouched after" threshold behind `stale`. */
  untouched_months: number;
  /** Published pages whose text never reached the search index. */
  unindexed_pages: DocRef[];
  links_checked_at: string | null;
  /** Whether the backups are fresh and a restore drill has proven them. */
  backup_safety: DrillStatus;
}

export const contentHealth = async (): Promise<HealthReport> => (await authed("/api/admin/health")).json();

export type HealthTone = "e" | "w" | "i";

/** One row of the card, as the board words it; `key` names the list it opens. */
export interface HealthRow {
  key: string;
  tone: HealthTone;
  title: string;
  detail: string;
  action: "fix" | "review" | "suggest" | "list";
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Titles joined the board's way, "Consistent hashing · Raft · EXPLAIN", capped at three. */
export function titleList(docs: DocRef[], cap = 3): string {
  const shown = docs.slice(0, cap).map((d) => d.title);
  return docs.length > cap ? `${shown.join(" · ")} · +${docs.length - cap}` : shown.join(" · ");
}

/** The card's rows, worst first: unrestorable backups, broken links, then each outdated crate, orphans, old posts still read. */
export function healthRows(report: HealthReport): HealthRow[] {
  const rows: HealthRow[] = [];
  const broken = report.broken_links;
  if (broken.length > 0) {
    const docs = uniqueDocs(broken.flatMap((b) => b.docs));
    rows.push({
      key: "links",
      tone: "e",
      title: `${plural(broken.length, "external link")} ${broken.length === 1 ? "returns" : "return"} ${statusWord(broken)}`,
      detail: titleList(docs),
      action: "fix",
    });
  }
  const unreachable = report.unreachable_links;
  if (unreachable.length > 0) {
    rows.push({
      key: "unreachable",
      tone: "w",
      title: `${plural(unreachable.length, "external link")} did not answer`,
      detail: titleList(uniqueDocs(unreachable.flatMap((u) => u.docs))),
      action: "review",
    });
  }
  for (const krate of report.outdated_crates) {
    rows.push({
      key: `crate:${krate.name}`,
      tone: "w",
      title: `${krate.name} ${krate.pinned.join(", ")} in ${plural(krate.docs.length, "post")}; latest is ${releaseLine(krate.latest)}`,
      detail: "code blocks pin an old version",
      action: "review",
    });
  }
  const safetyTone = alertTone(report.backup_safety.alert);
  if (safetyTone !== "ok") {
    const row: HealthRow = {
      key: "backups",
      tone: safetyTone === "bad" ? "e" : safetyTone === "warn" ? "w" : "i",
      title: report.backup_safety.alert === "never_proven" ? "Backups have not been proven yet" : "Backups need attention",
      detail: report.backup_safety.reason,
      action: "review",
    };
    // A backup that cannot be restored outranks a broken link.
    if (safetyTone === "bad") rows.unshift(row);
    else rows.push(row);
  }
  if (report.orphans.length === 1) {
    rows.push({
      key: "orphans",
      tone: "w",
      title: `"${report.orphans[0].title}" has no links in`,
      detail: "an orphan on the graph",
      action: "suggest",
    });
  } else if (report.orphans.length > 1) {
    rows.push({
      key: "orphans",
      tone: "w",
      title: `${report.orphans.length} posts have no links in`,
      detail: "orphans on the graph",
      action: "suggest",
    });
  }
  if (report.images_without_alt.length > 0) {
    const images = report.images_without_alt.reduce((sum, page) => sum + page.images, 0);
    rows.push({
      key: "alt",
      tone: "w",
      title: `${plural(images, "image")} without alt text`,
      detail: titleList(report.images_without_alt),
      action: "fix",
    });
  }
  if (report.unindexed_pages.length > 0) {
    rows.push({
      key: "unindexed",
      tone: "w",
      title: `${plural(report.unindexed_pages.length, "page")} missing from search`,
      detail: "saving a page puts its words in the index",
      action: "review",
    });
  }
  if (report.stale.length > 0) {
    const views = report.stale.reduce((sum, s) => sum + s.views_30d, 0);
    rows.push({
      key: "stale",
      tone: "i",
      title: `${plural(report.stale.length, "post")} untouched for ${plural(report.untouched_months, "month")}`,
      detail: views > 0 ? `still read: ${compactCount(views)} ${views === 1 ? "view" : "views"} last month` : "not read last month",
      action: "list",
    });
  }
  return rows;
}

function uniqueDocs(docs: DocRef[]): DocRef[] {
  return [...new Map(docs.map((d) => [d.slug, d])).values()];
}

const UNREACHABLE_WORDS = {
  timeout: "timed out",
  unreachable: "could not be reached",
  refused: "points at a private address, so it was not fetched",
} as const;

export const unreachableWord = (state: keyof typeof UNREACHABLE_WORDS) => UNREACHABLE_WORDS[state];

/** "404" when every broken link says so, else "404 or 410". */
function statusWord(broken: HealthReport["broken_links"]): string {
  const statuses = [...new Set(broken.map((b) => b.status))].sort();
  return statuses.join(" or ");
}

/** "1.47.1" → "1.47"; "0.12.4" → "0.12". */
export function releaseLine(version: string): string {
  return version.split(".").slice(0, 2).join(".");
}

// ── Social card (PUT /api/admin/docs/{slug}/social) ──────────────────────────

export const saveSocialCard = async (slug: string, card: SocialSettings): Promise<SocialSettings> =>
  (await authed(`/api/admin/docs/${slug}/social`, { method: "PUT", body: JSON.stringify(card) })).json();

/** The first blockquote line of a post's Markdown, offered as the Quote layout's line. */
export function firstQuote(markdown: string): string | null {
  const line = markdown
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.startsWith(">") && l.replace(/^>+\s*/, "").length > 0);
  return line ? line.replace(/^>+\s*/, "").slice(0, CARD_QUOTE_MAX) : null;
}

// ── Import (POST /api/admin/import) ──────────────────────────────────────────

export type ImportSource =
  | { kind: "gist"; url: string }
  | { kind: "notebook" | "markdown"; name: string; content: string };

export interface ImportResult {
  slug: string;
  title: string;
  headings: number;
  code_blocks: number;
  paragraphs: number;
  figures: number;
}

/** The server takes up to 16 MB; a notebook is sent as text, figures inline. */
export const IMPORT_MAX_BYTES = 15 * 1024 * 1024;

export const importDraft = async (source: ImportSource): Promise<ImportResult> =>
  (await authed("/api/admin/import", { method: "POST", body: JSON.stringify(source) })).json();

/** Which import a file is, by its extension; `null` for one the importer can't read. */
export function importKindOf(fileName: string): "notebook" | "markdown" | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (ext === "ipynb") return "notebook";
  if (["md", "markdown", "mdx"].includes(ext)) return "markdown";
  return null;
}

/** "1 heading, 3 code blocks, 2 paragraphs": what the draft holds, leaving out what it has none of. */
export function importSummary(result: ImportResult): string {
  const parts = [
    [result.headings, "heading"],
    [result.code_blocks, "code block"],
    [result.paragraphs, "paragraph"],
    [result.figures, "figure"],
  ] as const;
  const named = parts.filter(([n]) => n > 0).map(([n, noun]) => `${n} ${noun}${n === 1 ? "" : "s"}`);
  return named.length > 0 ? named.join(", ") : "an empty draft";
}
