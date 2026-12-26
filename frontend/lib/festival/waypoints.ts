import { smooth } from "./look";

/** Where something is at a second, and it stops for a breath at each of these places: before the first one it is at the first, and after the last one at the last. */
export const waypoints = (steps: readonly (readonly [second: number, x: number, y: number])[]) => (t: number): readonly [x: number, y: number] => {
  const next = steps.findIndex(([when]) => when > t);
  const [from, x, y] = steps[next < 0 ? steps.length - 1 : Math.max(0, next - 1)];
  if (next < 1) return [x, y];
  const [to, toX, toY] = steps[next];
  const k = smooth((t - from) / (to - from));
  return [x + (toX - x) * k, y + (toY - y) * k];
};
