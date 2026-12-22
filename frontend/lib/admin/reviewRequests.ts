import { formatDay } from "../dates";
import { placeHref } from "../editor/showPlace";
import { authed } from "./client";
import { timeAgo } from "./notifications";

/** One open review link on any draft (Author tools → Review requests). */
export type ReviewRequest = {
  token: string;
  slug: string;
  title: string;
  views: number;
  expires_at: string;
  comments: number;
  /** Comments neither resolved nor answered. */
  waiting: number;
  /** The newest one waiting, else the newest one. */
  comment: { id: string; anchor: string; body: string; author: string; created_at: string; paragraph: number | null } | null;
};

export const adminReviewRequests = async (): Promise<ReviewRequest[]> => (await authed("/api/admin/review-requests")).json();

export const adminExtendReviewLink = (token: string) => authed(`/api/admin/review-links/${token}/extend`, { method: "POST" });

export const adminReopenReviewLink = (token: string) => authed(`/api/admin/review-links/${token}/reopen`, { method: "POST" });

const DAY_MS = 24 * 60 * 60 * 1000;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "3 open links, 2 comments waiting". */
export function requestsInWords(requests: ReviewRequest[]): string {
  const waiting = requests.reduce((sum, request) => sum + request.waiting, 0);
  return `${count(requests.length, "open link")}, ${waiting === 0 ? "nothing waiting" : `${count(waiting, "comment")} waiting`}`;
}

/** How a draft's review stands: "2 comments to answer, opened 5 times", "all 4 comments answered", "not opened yet". */
export function standing(request: ReviewRequest): string {
  const opened = request.views === 0 ? "not opened yet" : request.views === 1 ? "opened once" : `opened ${request.views} times`;
  if (request.waiting > 0) return `${count(request.waiting, "comment")} to answer, ${opened}`;
  if (request.comments > 1) return `all ${request.comments} comments answered`;
  if (request.comments === 1) return "its one comment is answered";
  return opened;
}

/** "Ana, 2 h ago, on paragraph 4". */
export function saidBy(comment: NonNullable<ReviewRequest["comment"]>, now: Date): string {
  return [comment.author, timeAgo(comment.created_at, now), comment.paragraph && `on paragraph ${comment.paragraph}`].filter(Boolean).join(", ");
}

/** "closes in 3 d", or "closes today". */
export function closes(request: ReviewRequest, now: Date): string {
  const at = new Date(request.expires_at);
  if (formatDay(at, { local: true }) === formatDay(now, { local: true })) return "closes today";
  return `closes in ${Math.max(1, Math.round((at.getTime() - now.getTime()) / DAY_MS))} d`;
}

/** What the row offers first: an answer to a comment, more time for a link about to close, or the draft. */
export function nextStep(request: ReviewRequest, now: Date): "answer" | "extend" | "open" {
  if (request.waiting > 0) return "answer";
  return new Date(request.expires_at).getTime() - now.getTime() < DAY_MS ? "extend" : "open";
}

/** The draft, opened at the words a comment is about with the box for the answer ready (see `AnswerCard`). */
export const answerHref = (request: ReviewRequest) => `${placeHref(request.slug, request.comment?.anchor ?? "")}&answer=1`;
