import { CARD_QUOTE_MAX, type SocialSettings } from "../socialCard";
import { authed } from "./client";
import { weekdayName } from "../dates";
import { plural } from "../plural";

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
  const named = parts.filter(([n]) => n > 0).map(([n, noun]) => plural(n, noun));
  return named.length > 0 ? named.join(", ") : "an empty draft";
}
