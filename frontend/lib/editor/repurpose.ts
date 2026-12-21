/**
 * One post, four channels (AGENT-PLAN W8): what a model is asked for each channel, and the checks that decide whether what it
 * wrote can be pasted. Nothing is posted anywhere; the owner copies the text. The link back to the site is added here, never
 * written by the model, so it cannot be invented, and every number in a piece must be one the post contains.
 */

export type Channel = "x" | "linkedin" | "newsletter" | "devto";

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: "x", label: "X thread" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "newsletter", label: "Newsletter" },
  { id: "devto", label: "Dev.to" },
];

export const X_LIMIT = 280;
/** X counts every link as 23 characters whatever its length. */
const X_LINK_WEIGHT = 23;
export const LINKEDIN_LIMIT = 3000;
export const NEWSLETTER_LIMIT = 600;
export const DEVTO_TAG_LIMIT = 4;

/** How much of a long post the model reads; the start carries the argument. */
export const SOURCE_CHARS = 8000;

const SHARED_RULES = "Use only facts, numbers, names and code from the post; invent nothing and add no link.";

export const INSTRUCTIONS: Record<Exclude<Channel, "devto">, string> = {
  x: `Write an X thread about this post: four to eight tweets, each at most 260 characters, plain text, no hashtags, no numbering. The first tweet is the hook: the problem or the surprising claim, not the word "thread". ${SHARED_RULES} Separate the tweets with a line holding only ---. Answer with the tweets only.`,
  linkedin: `Write a LinkedIn post about this post: a one-line hook, then short paragraphs separated by blank lines, at most 1500 characters, and up to three hashtags on the last line. ${SHARED_RULES} Answer with the post only.`,
  newsletter: `Write a newsletter blurb for this post: two to four sentences, at most 500 characters, saying what the reader will learn and why it matters. ${SHARED_RULES} Answer with the blurb only.`,
};

const LINK = /https?:\/\/[^\s)]+/g;

/** A tweet's length the way X counts it: links are a fixed weight. */
export function xLength(text: string): number {
  return [...text.replace(LINK, "x".repeat(X_LINK_WEIGHT))].length;
}

/** The tweets in a model's answer: split on `---` (or blank lines when it forgot), with any numbering it added taken off. */
export function parseThread(answer: string): string[] {
  const parts = answer.includes("---") ? answer.split(/^\s*-{3,}\s*$/m) : answer.split(/\n\s*\n/);
  return parts.map((part) => part.trim().replace(/^\(?\d+\s*\/\s*\d+\)?[\s:.-]*/, "").trim()).filter(Boolean);
}

export type Piece = { text: string; count: number; limit: number; problems: string[] };

const links = (text: string) => text.match(LINK)?.length ?? 0;

/** Numbers of two or more digits (and decimals) in `output` that the post never says, which a model would have made up. */
export function unknownNumbers(output: string, source: string): string[] {
  const known = source.replace(/(\d),(?=\d{3})/g, "$1");
  const found = output.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [];
  return [...new Set(found.filter((number) => (number.length > 1 || number.includes(".")) && !known.includes(number)))];
}

/** The thread as it will be pasted: numbered, with the link back as the last tweet, and each tweet checked. */
export function xThread(parts: string[], url: string, source: string): Piece[] {
  const closing = `Full write-up: ${url}`;
  const all = [...parts, closing];
  return all.map((part, index) => {
    const text = `${index + 1}/${all.length} ${part}`;
    const count = xLength(text);
    const problems: string[] = [];
    if (count > X_LIMIT) problems.push(`${count - X_LIMIT} over the limit`);
    if (index < parts.length && links(part) > 0) problems.push("a link outside the last tweet");
    const invented = index < parts.length ? unknownNumbers(part, source) : [];
    if (invented.length > 0) problems.push(`not in the post: ${invented.join(", ")}`);
    return { text, count, limit: X_LIMIT, problems };
  });
}

function single(text: string, limit: number, source: string, maxLinks: number): Piece {
  const count = [...text].length;
  const problems: string[] = [];
  if (count > limit) problems.push(`${count - limit} over the limit`);
  if (links(text) > maxLinks) problems.push("the link is added for you; remove the ones in the text");
  const invented = unknownNumbers(text, source);
  if (invented.length > 0) problems.push(`not in the post: ${invented.join(", ")}`);
  return { text, count, limit, problems };
}

/** A LinkedIn post, with the link on its own last line. */
export function linkedInPost(text: string, url: string, source: string): Piece {
  const checked = single(text.trim(), LINKEDIN_LIMIT, source, 0);
  const piece = { ...checked, text: `${checked.text}\n\n${url}` };
  return { ...piece, count: [...piece.text].length };
}

export function newsletterBlurb(text: string, url: string, source: string): Piece {
  const checked = single(text.trim(), NEWSLETTER_LIMIT, source, 0);
  const piece = { ...checked, text: `${checked.text}\n\n[Read the post](${url})` };
  return { ...piece, count: [...checked.text].length };
}

/** Dev.to allows four tags of letters and digits only. */
export function devtoTags(tags: string[]): string[] {
  const cleaned = tags.map((tag) => tag.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean);
  return [...new Set(cleaned)].slice(0, DEVTO_TAG_LIMIT);
}

/** Relative addresses (`/uploads/a.png`, `/writing/b`) only work on the site, so a cross-post gets them in full. */
export function absoluteLinks(markdown: string, origin: string): { markdown: string; changed: number } {
  let changed = 0;
  const out = markdown.replace(/(\]\()(\/(?!\/)[^)\s]*)/g, (_, open: string, path: string) => {
    changed += 1;
    return `${open}${origin}${path}`;
  });
  return { markdown: out, changed };
}

/** A Dev.to article: front matter with the canonical link back, then the post as plain Markdown. */
export function devtoArticle(input: { title: string; summary: string; tags: string[]; url: string; plainBody: string; origin: string }): { text: string; notes: string[] } {
  const { markdown, changed } = absoluteLinks(input.plainBody, input.origin);
  const tags = devtoTags(input.tags);
  const front = [
    "---",
    `title: ${JSON.stringify(input.title)}`,
    "published: false",
    ...(input.summary ? [`description: ${JSON.stringify(input.summary.slice(0, 200))}`] : []),
    ...(tags.length > 0 ? [`tags: ${tags.join(", ")}`] : []),
    `canonical_url: ${input.url}`,
    "---",
  ].join("\n");
  const notes = [`canonical_url points back to ${input.url}`, "published: false, so Dev.to keeps it a draft until you publish it there"];
  if (changed > 0) notes.push(`${changed} relative ${changed === 1 ? "address was" : "addresses were"} made full`);
  if (input.tags.length > tags.length) notes.push(`Dev.to takes ${DEVTO_TAG_LIMIT} tags of letters and digits; the rest were left out`);
  return { text: `${front}\n\n${markdown.trim()}\n`, notes };
}

/** The post, cut for the model. */
export function sourceFor(title: string, markdown: string): string {
  return `${title}\n\n${markdown.slice(0, SOURCE_CHARS)}`;
}
