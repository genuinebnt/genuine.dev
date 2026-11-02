/**
 * Ready-to-paste announcements for a post that has just gone live, one per place people share.
 * Pure text from the post's own fields: nothing here calls an AI or a network.
 */

export type ShareInput = { title: string; summary: string; tags: string[]; url: string; readingMinutes: number };

export type ShareVariant = {
  id: "short" | "thread" | "linkedin";
  label: string;
  text: string;
  /** The place's length limit, when it has one. */
  limit: number | null;
};

/** X counts every link as 23 characters whatever its length. */
export const X_LINK_LENGTH = 23;
export const X_POST_LIMIT = 280;
const HASHTAG_COUNT = 3;

/** A character count the way X reports it: code points, with the link at a fixed cost. */
export function xLength(text: string, url: string): number {
  return [...text.split(url).join("")].length + (text.includes(url) ? X_LINK_LENGTH : 0);
}

const hashtags = (tags: string[]) =>
  tags
    .slice(0, HASHTAG_COUNT)
    .map((tag) => `#${tag.replace(/[^\p{L}\p{N}]+/gu, "")}`)
    .filter((tag) => tag.length > 1)
    .join(" ");

/** `text` cut on a word boundary to at most `max` characters, with an ellipsis when it was cut. */
function clip(text: string, max: number): string {
  const characters = [...text.trim()];
  if (characters.length <= max) return characters.join("");
  const cut = characters.slice(0, Math.max(0, max - 1)).join("");
  const atWord = cut.replace(/\s+\S*$/, "");
  return `${atWord || cut}…`;
}

function shortPost({ title, summary, url }: ShareInput): string {
  const head = `New post: ${title}`;
  const frame = `${head}\n\n\n\n${url}`;
  const room = X_POST_LIMIT - xLength(frame, url);
  const body = summary.trim() && room > 20 ? clip(summary, room) : "";
  return body ? `${head}\n\n${body}\n\n${url}` : `${head}\n\n${url}`;
}

function thread({ title, summary, tags, url, readingMinutes }: ShareInput): string {
  const posts = [
    `1/ ${clip(`${title}${summary.trim() ? `: ${summary.trim()}` : ""}`, 250)}`,
    `2/ ${readingMinutes} min read.${hashtags(tags) ? ` ${hashtags(tags)}` : ""}`,
    `3/ Read it here: ${url}`,
  ];
  return posts.join("\n\n");
}

function linkedIn({ title, summary, tags, url, readingMinutes }: ShareInput): string {
  const lines = [title, summary.trim(), `${readingMinutes} min read: ${url}`, hashtags(tags)];
  return lines.filter(Boolean).join("\n\n");
}

export function shareVariants(input: ShareInput): ShareVariant[] {
  return [
    { id: "short", label: "Short", text: shortPost(input), limit: X_POST_LIMIT },
    { id: "thread", label: "Thread", text: thread(input), limit: null },
    { id: "linkedin", label: "LinkedIn", text: linkedIn(input), limit: 3000 },
  ];
}
