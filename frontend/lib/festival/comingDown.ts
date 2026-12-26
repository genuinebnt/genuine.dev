import { TAU, seeded, smooth, type Pen } from "./look";
import type { Falling } from "./scatter";
import { PICTURE_LOOP } from "./stage";
import { AIR, HIGH, HIGHEST, OVER_ROW, RIGHT, type Frame, type Vista } from "./vista";

/** How high they begin: at the top of a large card, and elsewhere as high as the title's own row, for over that are words. */
const FROM_UP = { card: HIGH, row: HIGHEST - OVER_ROW };
/** How wide a stretch is that all `count` of them come down in, and how far one sways. */
const [STRETCH, SWAY] = [540, 8];
/** Steps that fill a stretch evenly, however many there are: two that are next to each other never come down together. */
const EVENLY = 0.618034;
/** The pace of the slowest and of the fastest, where 1 is that of the theme. What is far away is slower, and paler too. */
const PACES = { alike: [0.85, 1.15], byDepth: [0.6, 1.4] } as const;
const STRENGTHS = [0.45, 0.95] as const;
const between = ([least, most]: readonly [number, number], share: number) => least + (most - least) * share;

/** Everywhere but inside `path`. */
const keepOut = (g: Pen, path: string, from: number) => {
  const free = new Path2D(path);
  free.rect(from, -HIGH, RIGHT - from, HIGH + 2);
  g.clip(free, "evenodd");
};

/** The same picture with snow, petals or leaves coming down in it, but not inside `dry`: under a roof, in a den. They pass before what stands still and behind what moves, so that none lies on a face or in a flame. */
export const withWhatFalls = ({ view, moves }: Vista, { count, seconds, place, near }: Falling, { isDeep, isStrip }: Frame, dry?: string): Vista => ({
  view,
  moves: (g, t, begins) => {
    const from = isStrip ? begins : Math.max(AIR.from, begins);
    const thinned = (x: number) => (isStrip ? 1 : smooth((x - AIR.from) / AIR.thins));
    const up = isDeep ? FROM_UP.card : FROM_UP.row;
    g.save();
    if (dry) keepOut(g, dry, from);
    const r = seeded(27);
    const wide = RIGHT - from;
    const many = Math.ceil((count * wide) / STRETCH);
    for (let i = 0; i < many; i++) {
      const own = () => seeded(i * 31 + 7);
      const depth = near?.(own());
      const pace = depth === undefined ? between(PACES.alike, r()) : between(PACES.byDepth, depth);
      const rounds = Math.max(1, Math.round((PICTURE_LOOP / seconds) * pace));
      const p = (i * EVENLY + 0.1 * r() + (t / PICTURE_LOOP) * rounds) % 1;
      const x = from + ((i + r()) / many) * wide + Math.sin(p * TAU + i) * SWAY;
      g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * between(STRENGTHS, depth ?? 1) * thinned(x);
      place(g, x, -up * (1 - p), own(), i, p);
    }
    g.restore();
    moves?.(g, t, begins);
  },
});
