import { smooth, type Pen } from "../look";
import type { LibraryThings } from "./things";

/** Where somebody with a trolley is: `way` is -1 to the left and 1 to the right, in between they turn round, and `steps` is how far they have come since. */
export type Walk = { x: number; way: number; steps: number };

/** A trolley goes nowhere by itself. */
export const leftAt = (x: number): Walk => ({ x, way: -1, steps: 0 });

/** From `near` to `far` and back in one turn, with a rest at each end while the trolley is turned round. */
export function thereAndBack(turn: number, near: number, far: number): Walk {
  const half = (turn * 2) % 1;
  const gone = Math.min(1, half / 0.86);
  const back = turn >= 0.5;
  const way = Math.sign(far - near) * (1 - 2 * smooth((half - 0.9) / 0.06));
  return { x: back ? far + (near - far) * gone : near + (far - near) * gone, way: back ? -way : way, steps: gone * Math.abs(far - near) };
}

/** The archivist and the trolley, with their feet at 0, 0 of `x`. `size` is how large they are there, so that the wheels and the feet do not slip. */
export function pushTrolley(g: Pen, { trolley, archivist, pool }: LibraryThings, { x, way, steps }: Walk, y: number, size = 1) {
  // Nobody is flat, not even while turning.
  const side = Math.abs(way) < 0.24 ? Math.sign(way || 1) * 0.24 : way;
  const walked = steps / size;
  g.save();
  g.translate(x + way * -16 * size, y);
  g.scale(side * size, size);
  pool(g, 14, 0, 26, 5, 0.12);
  trolley(g, walked / 1.4);
  archivist(g, walked && Math.abs(way) === 1 ? walked / 4.6 : undefined);
  g.restore();
}
