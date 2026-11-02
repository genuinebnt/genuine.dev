import { API } from "./api";
import type { ReviewAccess, ReviewComment } from "./admin/authorTools";

/** The draft a review link shows while it is open. */
export type ReviewPage = {
  title: string;
  summary: string | null;
  topic: string;
  reading_min: number;
  body_html: string;
  access: ReviewAccess;
  expires_at: string;
  comments: ReviewComment[];
};

/** Null for an unknown, expired or revoked token: the server answers all three the same. */
export async function fetchReview(token: string): Promise<ReviewPage | null> {
  const res = await fetch(`${API}/api/review/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`review ${res.status}`);
  return res.json();
}

export type ReviewerComment = { name: string; anchor: string; body: string; website: string };

export async function leaveReviewComment(token: string, comment: ReviewerComment): Promise<ReviewComment> {
  const res = await fetch(`${API}/api/review/${encodeURIComponent(token)}/comments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(comment),
  });
  if (res.status === 429) throw new Error("Too many comments at once. Try again in a minute.");
  if (res.status === 404) throw new Error("This link no longer takes comments.");
  if (!res.ok) {
    const reason = await res
      .json()
      .then((b: { error?: string }) => b.error)
      .catch(() => undefined);
    throw new Error(reason ?? "The comment did not go through.");
  }
  return res.json();
}

/** The passage a reviewer selected inside `root`, trimmed and capped to what the server stores. */
export function selectedPassage(root: HTMLElement, selection: Selection | null): string {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return "";
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return "";
  return selection.toString().replace(/\s+/g, " ").trim().slice(0, ANCHOR_MAX);
}

/** Matches `ANCHOR_MAX` in backend/src/domain/review.rs. */
export const ANCHOR_MAX = 300;
