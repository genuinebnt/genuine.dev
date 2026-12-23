import type { SentNewsletter } from "./client";
import { formatDay } from "../dates";
import { plural } from "../plural";

/** What went out: the post, or the digest by its own subject or its month. */
export function sentTitle(entry: SentNewsletter): string {
  if (entry.title) return entry.title;
  if (!entry.digest) return "A post since deleted";
  return `Digest of ${formatDay(entry.queued_at, { local: true })}`;
}

/** "new post, 212 sent, 12 Dec": the grey line, with what is still waiting while the outbox works through it. */
export function sentDetail(entry: SentNewsletter): string {
  const parts = [entry.digest ? plural(entry.posts, "post") : "new post", `${entry.sent.toLocaleString("en")} sent`];
  if (entry.waiting > 0) parts.push(`${entry.waiting.toLocaleString("en")} waiting`);
  parts.push(formatDay(entry.queued_at, { local: true }));
  return parts.join(", ");
}
