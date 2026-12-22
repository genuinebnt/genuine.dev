const LOOK_MS = 1200;
const WORD_MS = 300;
const SHORTEST_MS = 3000;
const LONGEST_MS = 10_000;

/** How long a playing walkthrough holds a step: a look at what changed, then the time it takes to read the step's words. */
export function stepHoldMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.min(LONGEST_MS, Math.max(SHORTEST_MS, LOOK_MS + words * WORD_MS));
}
