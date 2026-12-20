/**
 * Sentences that state something a reader may want a source for: a measured number, a percentage, a multiplier,
 * a year-dated figure, or an absolute ("always", "never", "the fastest"). A local pass only: it can say a claim has
 * no link beside it, not whether it is true; the model's review checks the facts.
 */

const NUMBERED = /\b\d+(?:[.,]\d+)?\s?(?:%|percent|x\b|×|times\b|ms\b|µs\b|ns\b|MB\b|GB\b|KB\b|req\/s\b|ops\/s\b)|\b(?:twice|half|double|triple|10x|100x)\b[^.]*\b(?:as fast|faster|slower|smaller|larger|cheaper)\b/i;
const ABSOLUTE = /\b(?:always|never|every single|no one|nobody|the (?:fastest|slowest|best|worst|only)|guaranteed|impossible)\b/i;

/** A sentence from `text` that reads as a claim worth a source, or null. */
export function claimIn(text: string): string | null {
  const sentences = text.split(/(?<=[.!?])\s+/);
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    // A question or a very short fragment states nothing.
    if (trimmed.length < 25 || trimmed.endsWith("?")) continue;
    if (NUMBERED.test(trimmed) || ABSOLUTE.test(trimmed)) return trimmed;
  }
  return null;
}
