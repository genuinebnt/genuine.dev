import { authed } from "./client";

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

/** The link the card shows: the newest one still open, else none (the owner makes one). */
export function currentLink(links: ReviewLink[]): ReviewLink | null {
  return links.find((link) => link.state === "open") ?? null;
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

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

/** "next slot Tue", or "next slot today", from the stats' UTC date. */
export function nextSlotLabel(slot: WritingStats["next_slot"], today: Date): string | null {
  if (!slot) return null;
  const todayKey = today.toISOString().slice(0, 10);
  if (slot.date === todayKey) return "next slot today";
  return `next slot ${WEEKDAY.format(new Date(`${slot.date}T00:00:00Z`))}`;
}
