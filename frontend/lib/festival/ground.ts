import type { Pen, Rgb } from "./look";
import { RIGHT } from "./vista";

/** So far to the left the ground of a picture goes, and the floor of a room. */
export const GROUND_ENDS = -440;

/** The colour of a long ground: it comes out of the page at the left, and it gets weaker again at the right edge. */
export const along = (g: Pen, colour: Rgb, most: number) => {
  const across = g.createLinearGradient(GROUND_ENDS, 0, RIGHT, 0);
  for (const [share, much] of [[0, 0], [0.42, 0.7], [0.88, 1], [1, 0.5]] as const) across.addColorStop(share, `rgba(${colour},${much * most})`);
  return across;
};
