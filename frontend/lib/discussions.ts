/**
 * The comments under a post, which are a GitHub Discussion. The browser talks to our own API on the
 * same origin, so the reader's sign-in cookie goes with every call and GitHub is never called from
 * the page.
 */
import { formatDay, DAY_MS } from "./dates";
import { plural } from "./plural";
import { relativeAge } from "./siteStatus";

/** GitHub's eight reactions, in the order it lists them. */
export const REACTIONS = [
  { kind: "THUMBS_UP", glyph: "👍", label: "Thumbs up" },
  { kind: "THUMBS_DOWN", glyph: "👎", label: "Thumbs down" },
  { kind: "LAUGH", glyph: "😄", label: "Laugh" },
  { kind: "HOORAY", glyph: "🎉", label: "Hooray" },
  { kind: "CONFUSED", glyph: "😕", label: "Confused" },
  { kind: "HEART", glyph: "❤️", label: "Heart" },
  { kind: "ROCKET", glyph: "🚀", label: "Rocket" },
  { kind: "EYES", glyph: "👀", label: "Eyes" },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]["kind"];
export type Reaction = { kind: ReactionKind; count: number; mine: boolean };
export type Person = { login: string; url: string };

export type ThreadComment = {
  id: string;
  /** `null` when the account was deleted. */
  author: Person | null;
  is_owner: boolean;
  /** Safe HTML written by our own server. */
  html: string;
  /** The words as typed, sent only to someone who may edit them. */
  markdown?: string;
  created_at: string;
  url: string;
  upvotes: number;
  reactions: Reaction[];
  can_edit: boolean;
  can_delete: boolean;
  /** Hidden or deleted on GitHub, kept as a place for its replies. */
  removed: boolean;
  replies: ThreadComment[];
};

export type Discussion = {
  /** `false` when comments are switched off or not set up. */
  enabled: boolean;
  viewer: Person | null;
  /** `null` until the first comment opens a Discussion for the post. */
  thread: { url: string; locked: boolean; total: number; more: boolean; comments: ThreadComment[] } | null;
};

/** "just now", "2 days ago", then the day itself once it is a week old. */
export function commentTime(iso: string, now: number): string {
  const age = now - Date.parse(iso);
  if (age < 60_000) return "just now";
  return age < 7 * DAY_MS ? relativeAge(iso, now) : formatDay(iso, { year: "auto" });
}

export function countLabel(total: number): string {
  if (total === 0) return "Comments";
  return plural(total, "comment");
}

/** The reactions as they read once the reader gives or takes back `kind`, before GitHub answers. */
export function withReaction(reactions: Reaction[], kind: ReactionKind, on: boolean): Reaction[] {
  const given = reactions.find((reaction) => reaction.kind === kind);
  if ((given?.mine ?? false) === on) return reactions;
  if (!given) return [...reactions, { kind, count: 1, mine: true }];
  return reactions
    .map((reaction) => (reaction === given ? { kind, count: reaction.count + (on ? 1 : -1), mine: on } : reaction))
    .filter((reaction) => reaction.count > 0);
}

const BASE = "/api/discussions";

/** The reader's GitHub sign-in is missing or has run out. */
export class SignedOut extends Error {}

/** A page load, not a fetch: GitHub asks the reader and sends them back to `path`. */
export const signInHref = (path: string) => `${BASE}/sign-in?return=${encodeURIComponent(path)}`;

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    cache: "no-store",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) throw new SignedOut("Your GitHub sign-in has run out.");
  if (!res.ok) {
    const refusal = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(refusal?.error ?? "That did not work. Try again in a moment.");
  }
  return res;
}

export async function readDiscussion(slug: string): Promise<Discussion> {
  return (await call("GET", `/posts/${encodeURIComponent(slug)}`)).json();
}

export async function postComment(slug: string, body: string, replyTo?: string): Promise<void> {
  await call("POST", `/posts/${encodeURIComponent(slug)}/comments`, { body, reply_to: replyTo ?? null });
}

export async function editComment(id: string, body: string): Promise<void> {
  await call("PATCH", `/comments/${encodeURIComponent(id)}`, { body });
}

export async function deleteComment(id: string): Promise<void> {
  await call("DELETE", `/comments/${encodeURIComponent(id)}`);
}

export async function setReaction(commentId: string, kind: ReactionKind, on: boolean): Promise<void> {
  await call("PUT", "/reactions", { comment_id: commentId, kind, on });
}

/** The comment as the page will show it, for the form's Preview tab. */
export async function previewComment(body: string): Promise<string> {
  return ((await (await call("POST", "/preview", { body })).json()) as { html: string }).html;
}

export async function signOut(): Promise<void> {
  await call("POST", "/sign-out");
}
