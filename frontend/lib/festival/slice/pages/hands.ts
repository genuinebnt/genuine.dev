import type { Pen } from "../../look";
import { line } from "../../pen";
import type { Skin } from "../../people";
import type { Holidays } from "./holidays";

/** Hands from near by. Each is drawn round its wrist at 0, 0 and points to the right, thumb on top; the back of it is 13 high, and it is 24 long with its fingers. */
export function hands({ pipe, inked }: Holidays) {
  const back = (g: Pen, { skin }: Skin) => inked(g, skin, "M-3 -4.6Q4 -7.6 11 -6.4Q15 -5 14.6 .4Q14.6 6 9 6.4Q2 7 -3 4.6Z");
  /** It holds something that goes along its middle: `held` is drawn between the palm and the fingers. */
  const holds = (g: Pen, skin: Skin, held: () => void, { finger = 3.4 }: { finger?: number } = {}) => {
    back(g, skin);
    held();
    for (const [x, long] of [[13.4, 5], [10, 5.8], [6.6, 5.8], [3.4, 5]] as const) pipe(g, skin.skin, finger, `M${x} ${long - 2}Q${x + 0.8} 0 ${x - 0.4} ${-long + 3.6}`, 1.4);
    pipe(g, skin.skin, 3.6, "M0 -4.4Q6 -7 12.6 -4", 1.4);
  };
  /** One finger out. `bent` is how far its tip goes down, and `out` is 1 as long as it points and 0 when it is shut with the others. */
  const points = (g: Pen, skin: Skin, bent = 0, out = 1) => {
    const folds = 1 - out;
    pipe(g, skin.skin, 3.8, "M4 5Q10 7.4 12.6 4.4", 1.4);
    back(g, skin);
    pipe(g, skin.skin, 3.8, `M9 -3.4L${16.6 - 2 * folds} ${-3.4 - bent * 0.4 + 0.6 * folds}L${24 - 12.6 * folds} ${-2.6 + bent + 1.6 * folds}`, 1.4);
    for (const [y, x] of [[5, 13], [1.6, 14.4]] as const) pipe(g, skin.skin, 3.6, `M9 ${y - 0.6}Q${x + 2} ${y - 1.4} ${x} ${y + 1.6}L10.4 ${y + 1.4}`, 1.4);
    pipe(g, skin.skin, 3.8, "M1 -3.6Q6 -7.8 12.4 -6.2", 1.4);
  };
  /** Fingers that scratch: `curl` from 0, long, to 1, hooked. */
  const scratches = (g: Pen, skin: Skin, curl: number) => {
    back(g, skin);
    for (const [y, x] of [[5, 18], [1.6, 21], [-2, 21.6], [-5, 19]] as const) pipe(g, skin.skin, 3.5, `M10 ${y}L${x - 3 * curl} ${y - 1.4 * curl}L${x + 3 - 5 * curl} ${y + 3 + 1.6 * curl}`, 1.4);
    pipe(g, skin.skin, 3.7, `M1 -4Q6 -9 ${12 - 2 * curl} -8`, 1.4);
  };
  /** Thumb and first finger together, and the rest of them half shut. They meet at 23, -1. `isOld` has a fold at every joint. */
  const pinches = (g: Pen, skin: Skin, isOld = false) => {
    back(g, skin);
    for (const [y, x] of [[5.4, 15.4], [2.4, 17.6]] as const) pipe(g, skin.skin, 3.5, `M8 ${y}L${x} ${y + 0.8}L${x - 3.4} ${y + 3.2}`, 1.4);
    pipe(g, skin.skin, 3.6, "M9 -4.6L17.4 -5.6L22.6 -1.6", 1.4);
    pipe(g, skin.skin, 3.7, "M2 .6Q9 3 15 1L22 -.2", 1.4);
    if (isOld) line(g, skin.shade, 0.8, "M4 -5q-.6 2 .4 3.6M8 -5.4q-.6 2 .2 3.4M16.4 -7q.8 1.4 .4 2.8M14 -.4q1 1.2 .8 2.4");
  };
  return { holds, points, scratches, pinches };
}
