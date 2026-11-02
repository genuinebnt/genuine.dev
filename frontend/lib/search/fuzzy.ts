/**
 * Fuzzy matching for palette commands: every character of the query must appear in
 * order. A literal substring beats scattered letters, word starts and runs score
 * higher, and the matched positions come back so the row can highlight them.
 */

export type FuzzyMatch = { score: number; at: number[] };

function startsWord(text: string, index: number): boolean {
  if (index === 0) return true;
  const before = text[index - 1];
  return /[\s\-_/.:>·]/.test(before) || (/[a-z]/.test(before) && /[A-Z]/.test(text[index]));
}

/** `null` when the query's characters do not all appear, in order, in the text. */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const wanted = query.toLowerCase().replace(/\s+/g, "");
  if (!wanted) return { score: 0, at: [] };
  const haystack = text.toLowerCase();

  const trimmed = query.toLowerCase().trim();
  const literal = haystack.indexOf(trimmed);
  if (literal >= 0) {
    const score =
      1000 - literal * 2 + (startsWord(text, literal) ? 120 : 0) + (literal === 0 ? 200 : 0) + (trimmed.length === haystack.length ? 300 : 0);
    return { score, at: Array.from({ length: trimmed.length }, (_, k) => literal + k) };
  }

  const at: number[] = [];
  let score = 0;
  let previous = -2;
  let scattered = 0;
  let from = 0;
  for (const char of wanted) {
    const found = haystack.indexOf(char, from);
    if (found < 0) return null;
    at.push(found);
    const adjacent = found === previous + 1;
    if (!startsWord(text, found) && !adjacent) scattered++;
    score += 10 + (startsWord(text, found) ? 14 : 0) + (adjacent ? 18 : 0) - Math.min(8, found - from);
    previous = found;
    from = found + 1;
  }
  // Letters strewn through the text are noise: most must start a word or follow the one before.
  if (scattered > Math.floor(wanted.length / 4)) return null;
  return { score: score + (at[0] === 0 ? 40 : 0), at };
}

/** The text cut into runs, marking those that matched, for rendering `<mark>`s. */
export function highlightRuns(text: string, at: readonly number[]): { text: string; hit: boolean }[] {
  const hits = new Set(at);
  const runs: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = hits.has(i);
    const last = runs[runs.length - 1];
    if (last && last.hit === hit) last.text += text[i];
    else runs.push({ text: text[i], hit });
  }
  return runs;
}
