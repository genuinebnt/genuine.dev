import { ApiRequestError, type AiFeature } from "./client";
import { monthName as monthNameOf } from "../dates";

/** How each AI feature is described in Settings → AI (copy from the `Settings` board). */
export const FEATURE_COPY: Record<
  AiFeature,
  { title: string; detail: string; where: string; readersSee: boolean; usageLabel: string }
> = {
  rewrite: {
    title: "Rewrite, shorten, expand, fix tone",
    detail: "On a selection or the whole draft, shown as a diff to accept or discard.",
    where: "editor",
    readersSee: false,
    usageLabel: "Editor actions",
  },
  continue: {
    title: "Continue writing",
    detail: "New text at the cursor from an instruction, using what the site already says.",
    where: "editor",
    readersSee: false,
    usageLabel: "Continue writing",
  },
  passages: {
    title: "Matches by meaning in search",
    detail: "Embedding search over paragraphs, below the title and text matches.",
    where: "public · ⌘K",
    readersSee: true,
    usageLabel: "Meaning search",
  },
  analytics: {
    title: "Ask your analytics",
    detail: "Plain-language questions over the readers data.",
    where: "analytics",
    readersSee: false,
    usageLabel: "Ask your analytics",
  },
  brief: {
    title: "Insight wording",
    detail: "Rewords the insight cards on Articles, the Library and the admin home. The sentences work without it; every number is checked against the facts.",
    where: "articles · library · home",
    readersSee: false,
    usageLabel: "Insight wording",
  },
  companion: {
    title: "Reading companion",
    detail: "Readers can ask about a post, get a TL;DR or have a passage explained. Off until you switch it on; it spends from the cap below.",
    where: "public · every post",
    readersSee: true,
    usageLabel: "Reading companion",
  },
  reply: {
    title: "Draft replies",
    detail: "A first reply to a comment or guestbook note for you to edit. Only that message and the post's title are sent.",
    where: "comments · guestbook",
    readersSee: false,
    usageLabel: "Reply drafts",
  },
  agent: {
    title: "Assistant",
    detail: "Runs that read, propose and prepare for you to apply; it never publishes, deletes or sends. Off until you switch it on; it spends from the cap below.",
    where: "admin · every page",
    readersSee: false,
    usageLabel: "Assistant",
  },
  glossary: {
    title: "Glossary suggestions",
    detail: "Reads each published page once, and again when its words change, and leaves terms to define for your yes. Nothing is added to the glossary by itself.",
    where: "glossary · inbox",
    readersSee: false,
    usageLabel: "Glossary suggestions",
  },
};

/** Dollars as the Usage panel shows them: cents under a dollar, two decimals above. */
export function formatCost(usd: number): string {
  if (usd > 0 && usd < 0.01) return `${(usd * 100).toFixed(1)}¢`;
  if (usd > 0 && usd < 1) return `${Math.round(usd * 100)}¢`;
  return `$${usd.toFixed(2).replace(/\.00$/, "")}`;
}

export function monthName(date: Date): string {
  return monthNameOf(date.getUTCMonth() + 1);
}

/** What the connection test tells the owner when it fails: the server's own sentence when it sent one, else the likely cause by status. */
export function testFailureReason(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.reason) return error.reason;
    if (error.status === 429) return "The provider is rate-limiting this key. Wait a minute and test again.";
    if (error.status === 401) return "You are signed out. Sign in again and retry.";
  }
  return "Couldn't reach the provider. Check the key, the model name and, for a compatible server, the base URL.";
}

/** The most questions an hour the server accepts for one visitor of the guests' helper. */
export const MAX_GUEST_PER_HOUR = 200;

/** The hourly allowance typed into the Guests row: a whole number from 1 to the maximum, or null. */
export function parseGuestPerHour(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= MAX_GUEST_PER_HOUR ? value : null;
}

/** The longest the server keeps old changes undoable, and the shortest. */
export const MIN_JOURNAL_KEEP_DAYS = 7;
export const MAX_JOURNAL_KEEP_DAYS = 365;
/** The most setting changes a day the server accepts. */
export const MAX_SETTING_CHANGES_PER_DAY = 500;

/** A whole number of `min` to `max` typed into a field, or null. */
export function parseWholeIn(text: string, min: number, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

/** The most reference searches a day the server accepts. */
export const MAX_REFERENCE_SEARCHES_PER_DAY = 200;
/** The most web searches a day the server accepts. */
export const MAX_WEB_SEARCHES_PER_DAY = 500;
