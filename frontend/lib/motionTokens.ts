/**
 * The motion tokens for script-driven motion (board 25, M174). `styles/_tokens.scss` holds the same
 * numbers as `--dur-fast`, `--dur`, `--dur-slow` and `--stagger`; `motionTokens.test.ts` fails if the two drift.
 */
export const DURATION_MS = { fast: 120, base: 180, slow: 280 } as const;

/** The site's two curves: decelerate for things arriving, overshoot for pops and switches. */
export const EASING = {
  standard: "cubic-bezier(0.22, 1, 0.36, 1)",
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/** Gap between the starts of a staggered group, in milliseconds. */
export const STAGGER_STEP_MS = 45;

/** Staggers stop after this many items; the rest appear together with the last one (M171). */
export const STAGGER_LIMIT = 8;

/** The animation delay of the item at `index` in a staggered group. */
export function staggerDelayMs(index: number): number {
  return Math.min(index, STAGGER_LIMIT) * STAGGER_STEP_MS;
}
