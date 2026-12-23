import { plural } from "../plural";

/**
 * Split into a series (AGENT-PLAN §65.4 C5): where a long post is cut. The cuts are the editor's, by rule, at headings and
 * never inside a block, so no model can move text; the assistant only names each part and writes its recap afterwards.
 *
 * Each part keeps at least `MIN_PART_WORDS` words, the parts are as close to the same length as the headings allow, and a
 * post with no way to make two such parts is told so instead of being cut badly.
 */

/** One top-level block of the post, as Markdown, with the heading it is when it is one. */
export interface SplitBlock {
  markdown: string;
  heading: { level: number; text: string } | null;
}

/** A part: the blocks `from` up to (not including) `to`. */
export interface SplitPart {
  from: number;
  to: number;
  /** The heading the part starts at, or `null` for the opening of the post. */
  heading: string | null;
  words: number;
  markdown: string;
}

export type SplitPlan = { kind: "parts"; parts: SplitPart[]; words: number } | { kind: "too-short"; words: number; headings: number; reason: string };

/** A part shorter than this does not read alone. */
export const MIN_PART_WORDS = 600;
/** The length the cuts aim for when there is a choice. */
export const TARGET_PART_WORDS = 1400;
export const MAX_PARTS = 8;

export const wordsIn = (markdown: string): number => markdown.split(/\s+/).filter(Boolean).length;

/** Cuts the post into parts, or says why it cannot be. */
export function planSplit(blocks: SplitBlock[]): SplitPlan {
  const counts = blocks.map((block) => wordsIn(block.markdown));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const headings = blocks.filter((block, index) => index > 0 && block.heading !== null).length;
  const tooShort = (reason: string): SplitPlan => ({ kind: "too-short", words: total, headings, reason });
  const most = Math.min(MAX_PARTS, Math.floor(total / MIN_PART_WORDS));
  const where = `This post is ${total.toLocaleString("en-US")} words and has ${plural(headings, "heading")}.`;
  if (most < 2) return tooShort(`${where} A series needs at least two parts of about ${MIN_PART_WORDS} words; nothing was proposed.`);

  const target = Math.max(2, Math.min(most, Math.round(total / TARGET_PART_WORDS)));
  // The shallowest headings are tried first: parts that start at the post's main sections read best.
  for (let level = 1; level <= 6; level += 1) {
    const cuts = blocks.flatMap((block, index) => (index > 0 && block.heading && block.heading.level <= level ? [index] : []));
    for (let parts = target; parts >= 2; parts -= 1) {
      const chosen = bestCuts(counts, cuts, total, parts);
      if (chosen) return { kind: "parts", parts: toParts(blocks, counts, chosen), words: total };
    }
  }
  return tooShort(`${where} No two of its headings leave parts of ${MIN_PART_WORDS} words each; nothing was proposed.`);
}

/**
 * The `parts - 1` cut blocks, among `cuts`, that leave every part at least `MIN_PART_WORDS` and the lengths closest to equal,
 * or `null` when there are none. A small dynamic programme: `best[k][j]` is the cheapest way to make the first k parts end at boundary j.
 */
function bestCuts(counts: number[], cuts: number[], total: number, parts: number): number[] | null {
  const before = [0];
  counts.forEach((count) => before.push(before[before.length - 1] + count));
  const bounds = [0, ...cuts.map((cut) => before[cut]), total];
  const last = bounds.length - 1;
  const ideal = total / parts;
  const cost = (a: number, b: number) => (bounds[b] - bounds[a] - ideal) ** 2;
  const long = (a: number, b: number) => bounds[b] - bounds[a] >= MIN_PART_WORDS;
  const best: number[][] = Array.from({ length: parts + 1 }, () => Array<number>(last + 1).fill(Infinity));
  const from: number[][] = Array.from({ length: parts + 1 }, () => Array<number>(last + 1).fill(-1));
  for (let j = 1; j <= last; j += 1) if (long(0, j)) best[1][j] = cost(0, j);
  for (let k = 2; k <= parts; k += 1) {
    for (let j = k; j <= last; j += 1) {
      for (let i = k - 1; i < j; i += 1) {
        if (best[k - 1][i] === Infinity || !long(i, j)) continue;
        const total_cost = best[k - 1][i] + cost(i, j);
        if (total_cost < best[k][j]) {
          best[k][j] = total_cost;
          from[k][j] = i;
        }
      }
    }
  }
  if (best[parts][last] === Infinity) return null;
  const chosen: number[] = [];
  for (let k = parts, j = last; k > 1; k -= 1) {
    j = from[k][j];
    chosen.unshift(cuts[j - 1]);
  }
  return chosen;
}

function toParts(blocks: SplitBlock[], counts: number[], cuts: number[]): SplitPart[] {
  const edges = [0, ...cuts, blocks.length];
  return edges.slice(0, -1).map((from, index) => {
    const to = edges[index + 1];
    const slice = blocks.slice(from, to);
    return {
      from,
      to,
      heading: slice[0]?.heading?.text ?? null,
      words: counts.slice(from, to).reduce((sum, count) => sum + count, 0),
      markdown: slice.map((block) => block.markdown.trim()).join("\n\n"),
    };
  });
}

/** The line under a part's title on the card: where it starts and where it ends, in the post's own headings. */
export function boundary(parts: SplitPart[], index: number): string {
  const start = parts[index].heading;
  const next = parts[index + 1]?.heading;
  const from = index === 0 ? "from the start" : `from “${start ?? "the opening"}”`;
  return `${from} · ${next ? `to “${next}”` : "to the end"}`;
}

/** What a draft's title is when the author has not typed one: the heading the part starts at, or the post's own title. */
export function fallbackTitle(part: SplitPart, postTitle: string, index: number): string {
  return part.heading ?? (postTitle.trim() ? postTitle.trim() : `Part ${index + 1}`);
}

/** The series name when none is typed: the post's title, which the proposal is split from. */
export function defaultSeriesName(postTitle: string): string {
  return postTitle.trim() || "Untitled series";
}
