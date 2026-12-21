/**
 * Text-quote anchors (AGENT-PLAN §39, W3C annotations): a passage is remembered by its words and a little text
 * either side, never by a position, so editing elsewhere cannot move it. Used to tie a reference to the sentence
 * it supports (R3); the editor and the reader both find the passage again with `locateQuote`.
 */

export interface TextQuote {
  quote: string;
  prefix?: string;
  suffix?: string;
}

export const QUOTE_LIMITS = { quote: 300, context: 80 } as const;
/** How much of the text before and after a passage is kept to tell repeats apart. */
const CONTEXT_CHARS = 32;
/** A passage that was lightly edited (a typo fixed, a word swapped) still counts when this much of it survives. */
const FUZZY_THRESHOLD = 0.82;

/** Whitespace runs as one space, and for each character of the result where it came from in the original. */
export function foldSpaces(text: string): { text: string; origin: number[] } {
  const origin: number[] = [];
  let folded = "";
  let pendingSpace = false;
  for (let i = 0; i < text.length; i += 1) {
    if (/\s/.test(text[i])) {
      pendingSpace = folded.length > 0;
      continue;
    }
    if (pendingSpace) {
      folded += " ";
      origin.push(i - 1);
      pendingSpace = false;
    }
    folded += text[i];
    origin.push(i);
  }
  return { text: folded, origin };
}

/** The anchor for `text.slice(start, end)`, or `null` when that is blank. */
export function anchorFor(text: string, start: number, end: number): TextQuote | null {
  const quote = foldSpaces(text.slice(start, end)).text;
  if (!quote) return null;
  const cut = (value: string) => foldSpaces(value).text;
  const prefix = cut(text.slice(Math.max(0, start - CONTEXT_CHARS), start));
  const suffix = cut(text.slice(end, end + CONTEXT_CHARS));
  return {
    quote: quote.slice(0, QUOTE_LIMITS.quote),
    ...(prefix ? { prefix: prefix.slice(-QUOTE_LIMITS.context) } : {}),
    ...(suffix ? { suffix: suffix.slice(0, QUOTE_LIMITS.context) } : {}),
  };
}

/** Where an anchor sits: the block and the character range in that block's own text. */
export interface Located {
  block: number;
  start: number;
  end: number;
  /** `false` when the words were edited a little and the nearest passage was taken instead. */
  exact: boolean;
}

function occurrences(haystack: string, needle: string): number[] {
  const found: number[] = [];
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) found.push(at);
  return found;
}

/** How many characters of `expected` match the end of `actual` (for a prefix), or the start (for a suffix). */
function agreement(expected: string | undefined, actual: string, fromEnd: boolean): number {
  if (!expected) return 0;
  let n = 0;
  while (n < expected.length && n < actual.length) {
    const a = fromEnd ? actual[actual.length - 1 - n] : actual[n];
    const e = fromEnd ? expected[expected.length - 1 - n] : expected[n];
    if (a !== e) break;
    n += 1;
  }
  return n;
}

function bigrams(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i += 1) {
    const pair = text.slice(i, i + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}

/** Sørensen–Dice similarity of two texts' character pairs: 1 for the same text, near 0 for unrelated ones. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const left = bigrams(a);
  const right = bigrams(b);
  let shared = 0;
  for (const [pair, count] of left) shared += Math.min(count, right.get(pair) ?? 0);
  return (2 * shared) / (a.length - 1 + (b.length - 1));
}

/** The words of a block with where each starts and ends, for sliding a window the length of the quote over it. */
function wordSpans(text: string): { start: number; end: number }[] {
  return [...text.matchAll(/\S+/g)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
}

function fuzzyIn(text: string, quote: string): { start: number; end: number; score: number } | null {
  const spans = wordSpans(text);
  const wanted = quote.split(" ").length;
  let best: { start: number; end: number; score: number } | null = null;
  for (let size = Math.max(1, wanted - 2); size <= wanted + 2; size += 1) {
    for (let first = 0; first + size <= spans.length; first += 1) {
      const start = spans[first].start;
      const end = spans[first + size - 1].end;
      // Cheap length gate before comparing: a window much shorter or longer cannot be the same passage.
      if (Math.abs(end - start - quote.length) > quote.length * 0.3 + 4) continue;
      const score = similarity(text.slice(start, end).toLowerCase(), quote.toLowerCase());
      if (score >= FUZZY_THRESHOLD && (!best || score > best.score)) best = { start, end, score };
    }
  }
  return best;
}

/**
 * Finds an anchor again in a draft or a rendered post, given each block's text (blocks are searched
 * independently; a passage never spans two). The exact words win, the prefix and suffix choosing between
 * repeats; if the words are gone, a lightly edited version is accepted; otherwise `null`: the passage
 * no longer exists and the caller must show that rather than guess.
 * Offsets are in the block's original text, not the whitespace-folded one.
 */
export function locateQuote(blocks: string[], anchor: TextQuote): Located | null {
  const quote = foldSpaces(anchor.quote).text;
  if (!quote) return null;
  const folded = blocks.map(foldSpaces);

  let best: { block: number; at: number; score: number } | null = null;
  folded.forEach(({ text }, block) => {
    for (const at of occurrences(text, quote)) {
      const score = agreement(anchor.prefix, text.slice(0, at).trimEnd(), true) + agreement(anchor.suffix, text.slice(at + quote.length).trimStart(), false);
      if (!best || score > best.score) best = { block, at, score };
    }
  });
  const exact = best as { block: number; at: number; score: number } | null;
  if (exact) {
    const { origin } = folded[exact.block];
    return { block: exact.block, start: origin[exact.at], end: origin[exact.at + quote.length - 1] + 1, exact: true };
  }

  let near: { block: number; start: number; end: number; score: number } | null = null;
  folded.forEach(({ text }, block) => {
    const hit = fuzzyIn(text, quote);
    if (hit && (!near || hit.score > near.score)) near = { block, ...hit };
  });
  const closest = near as { block: number; start: number; end: number; score: number } | null;
  if (!closest) return null;
  const { origin } = folded[closest.block];
  return { block: closest.block, start: origin[closest.start], end: origin[closest.end - 1] + 1, exact: false };
}
