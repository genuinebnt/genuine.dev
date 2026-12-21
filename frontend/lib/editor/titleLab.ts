/**
 * The Title and hook lab and the TL;DR tool (AGENT-PLAN §64.3): what the model is asked for, how its answer is read, and
 * the lengths that are measured here rather than trusted to it. No React and no editor.
 */
import { slugFrom, SUMMARY_LIMIT, TITLE_SHOWN, uniqueSlug } from "./metadata";

/** A search result shows about this much of a description before it cuts it. */
export const OPENING_SHOWN = 155;

/** Titles and openings the lab asks for. */
export const LAB_COUNT = 5;

/** Words that make a title read like every other technical post; a title built on one is dropped when better ones remain. */
const FILLER = /\b(guide|journey|deep[- ]dive|ultimate|secrets?|unlock(?:ing)?|mastering|everything you need|introduction to|understanding|demystif\w+|supercharge|game[- ]?chang\w+|ninja)\b/i;

export const LAB_INSTRUCTION = `You name posts on a technical blog written by one engineer for other engineers. Suggest ${LAB_COUNT} titles and ${LAB_COUNT} opening sentences for the post below.

Titles: at most ${TITLE_SHOWN} characters, in sentence case, each from a different angle, in this order:
1. The plain subject and what the reader leaves with, e.g. "Reading Postgres EXPLAIN ANALYZE".
2. The tension or surprise in the post, e.g. "An LRU cache is easy; Rust won't let you write it".
3. The question the reader arrives with, e.g. "Why does SKIP LOCKED skip?".
4. The concrete claim or number the post proves, taken from the post, e.g. "Cutting p99 from 80 ms to 9 ms with a ring buffer".
5. The shortest honest version, at most five words.
Name the real thing from the post (the technology, the bug, the number, the trade-off), never a vague noun. Do not use: guide, journey, deep dive, ultimate, secrets, mastering, understanding, introduction to, demystifying, unlocking, everything you need. No emoji, no "?!" and no colon followed by filler. Start with "How to" only when the post is a recipe. Do not repeat the current title, and do not copy the author's other titles; they show the voice.

Openings: one or two sentences, at most ${OPENING_SHOWN} characters, that start with the problem or the surprise a reader has met, in the voice of the draft, and do not repeat any title.

Answer with exactly ${LAB_COUNT} lines that start "TITLE: " and then ${LAB_COUNT} lines that start "OPENING: ", nothing else.`;

/** The headings of a Markdown draft, in order, leaving out anything inside a code fence. */
export function outlineOf(markdown: string, limit = 14): string[] {
  let fenced = false;
  const headings: string[] = [];
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,4}\s+(.+?)\s*#*$/.exec(line)?.[1];
    if (heading) headings.push(heading.replace(/[*_`]/g, ""));
  }
  return headings.slice(0, limit);
}

/** What the model reads about the post. */
export interface LabMaterial {
  title: string;
  summary: string;
  markdown: string;
  tags?: string[];
  /** Titles of the author's other published posts, newest first: they show the voice. */
  otherTitles?: string[];
  /** Titles already offered this session, so "five more" is five different ones. */
  alreadyOffered?: string[];
}

/**
 * The draft is read from both ends: the start says what the problem is, the end says what was found, and the headings
 * between them show the shape. A long post is not sent whole.
 */
export function labMaterial(parts: LabMaterial, opening = 1400, closing = 700): string {
  const body = parts.markdown.trim();
  const long = body.length > opening + closing;
  const list = (label: string, items: string[] | undefined) => (items && items.length > 0 ? [`${label}:\n${items.map((item) => `- ${item}`).join("\n")}`] : []);
  return [
    `Current title: ${parts.title.trim() || "(none)"}`,
    `Summary: ${parts.summary.trim() || "(none)"}`,
    ...(parts.tags && parts.tags.length > 0 ? [`Tags: ${parts.tags.join(", ")}`] : []),
    ...list("Headings", outlineOf(body)),
    ...list("The author's other titles (for voice; do not copy)", parts.otherTitles?.slice(0, 12)),
    ...list("Titles already offered (offer different ones)", parts.alreadyOffered),
    `The draft, from the start:\n${long ? body.slice(0, opening) : body}`,
    ...(long ? [`The draft, from the end:\n${body.slice(-closing)}`] : []),
  ].join("\n\n");
}

const unquote = (text: string) => text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();

export interface LabIdeas {
  titles: string[];
  openings: string[];
}

/** Reads the model's lines. Anything that does not start with the two labels is ignored; repeats and empties are dropped. */
export function parseLab(answer: string): LabIdeas {
  const take = (label: string) => {
    const seen = new Set<string>();
    return answer
      .split("\n")
      .map((line) => new RegExp(`^\\W*${label}:\\s*(.+)$`, "i").exec(line.trim())?.[1])
      .map((text) => (text === undefined ? "" : unquote(text)))
      .filter((text) => text && !seen.has(text.toLowerCase()) && seen.add(text.toLowerCase()))
      .slice(0, LAB_COUNT);
  };
  return { titles: take("TITLE"), openings: take("OPENING") };
}

/**
 * Orders the titles for the author: those that fit a search result come first, filler-word ones last, and the current
 * title or a repeat of one already offered is dropped. The model's own order breaks ties, since it was asked for angles in turn.
 */
export function rankTitles(titles: string[], context: { current: string; offered?: readonly string[] }): string[] {
  const known = new Set([context.current, ...(context.offered ?? [])].map((title) => title.trim().toLowerCase()));
  const fresh = titles.filter((title) => !known.has(title.trim().toLowerCase()));
  const score = (title: string) => ([...title].length > TITLE_SHOWN ? 2 : 0) + (FILLER.test(title) ? 1 : 0);
  return fresh.map((title, order) => ({ title, order })).sort((a, b) => score(a.title) - score(b.title) || a.order - b.order).map(({ title }) => title);
}

/** One idea with its length measured and what a search result would show of it. */
export interface Measured {
  text: string;
  length: number;
  over: boolean;
  shown: string;
}

/** `text` cut at the last word before `limit`, with an ellipsis, as a result would. */
function cutAtWord(text: string, limit: number): string {
  const cut = text.slice(0, limit);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).replace(/[\s,;:.]+$/, "")}…`;
}

export function measureIdea(text: string, limit: number): Measured {
  const clean = text.trim();
  const over = [...clean].length > limit;
  return { text: clean, length: [...clean].length, over, shown: over ? cutAtWord(clean, limit) : clean };
}

export const measureTitle = (text: string) => measureIdea(text, TITLE_SHOWN);
export const measureOpening = (text: string) => measureIdea(text, OPENING_SHOWN);

export const TLDR_INSTRUCTION = `Summarise this technical blog post twice, using only what the post says. First one line starting "ONE: ", a single sentence of at most ${SUMMARY_LIMIT} characters for lists and search results. Then three lines starting "THREE: ", each a short bullet of the main points, in the order the post makes them. Answer with those four lines and nothing else.`;

export interface Tldr {
  oneLine: string;
  bullets: string[];
}

/** Reads "ONE:" and up to three "THREE:" lines; null when there is no one-line summary. */
export function parseTldr(answer: string): Tldr | null {
  const lines = answer.split("\n").map((line) => line.trim().replace(/^[-*•]\s*/, ""));
  const one = lines.map((line) => /^ONE:\s*(.+)$/i.exec(line)?.[1]).find(Boolean);
  if (!one) return null;
  const bullets = lines.flatMap((line) => /^THREE:\s*(.+)$/i.exec(line)?.[1] ?? []).map((bullet) => unquote(bullet).replace(/^[-*•]\s*/, "")).filter(Boolean);
  return { oneLine: unquote(one), bullets: bullets.slice(0, 3) };
}

/** The callout that sits at the top of a post: the one line, then the bullets. */
export function tldrCallout(tldr: Tldr): string {
  const list = tldr.bullets.map((bullet) => `- ${bullet}`).join("\n");
  return `:::callout note "TL;DR"\n${tldr.oneLine}${list ? `\n\n${list}` : ""}\n:::`;
}

/** Under this many words (with no summary either) there is too little to suggest from. */
export const LAB_MIN_WORDS = 40;

export function labHasMaterial(parts: { title: string; summary: string; words: number }): boolean {
  return parts.words >= LAB_MIN_WORDS || Boolean(parts.summary.trim());
}

/**
 * The slug after the title changes: it follows only while it is empty or is still what the old title made, and the post
 * is a draft. A slug the author typed, or a published address, stays. Null when nothing should change.
 */
export function slugFollowing(change: { previousTitle: string; newTitle: string; slug: string; mayChange: boolean; taken: ReadonlySet<string> }): string | null {
  if (!change.mayChange) return null;
  const autoDerived = change.slug === "" || change.slug === slugFrom(change.previousTitle) || change.slug.replace(/-\d+$/, "") === slugFrom(change.previousTitle);
  if (!autoDerived) return null;
  const next = slugFrom(change.newTitle);
  if (!next) return null;
  const unique = uniqueSlug(next, change.taken);
  return unique === change.slug ? null : unique;
}
