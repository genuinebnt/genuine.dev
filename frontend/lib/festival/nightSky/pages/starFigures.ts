import { TAU, glow, smooth, type Look, type Pen } from "../../look";
import { oval } from "../../oval";
import { nightInks } from "../inks";
import { stars } from "../stars";

/** A point of a figure and how bright a star stands on it. 0 is a corner without a star, and `gold` is the one everybody looks at first. */
export type Point = readonly [x: number, y: number, size: number, gold?: "gold"];

/** Figures that are on no chart: one lies in the grass, and there it is. Bright stars, a line from one to the next, and a few others that have nothing to do with it. */
export function starFigures(look: Look) {
  const { light, tone } = look;
  const { blue, gold, lamp } = nightInks(look);
  const { spark } = stars(look);
  const [ink, thread] = [light ? tone(0.7, blue) : "#f2f5ff", light ? tone(0.5, blue) : tone(0.62, blue)];
  const goldInk = light ? tone(0.86, gold) : "#ffe2a0";

  /** A star of that size, `lit` from 0 to 1. Each twinkles at its own time. */
  const star = (g: Pen, [x, y, size, isGold]: Point, lit: number, t: number) => {
    if (!size) return;
    const own = Math.abs(Math.round(x * 7 + y * 13));
    const twinkle = 0.5 + 0.5 * Math.sin((t / 60) * TAU * (11 + (own % 9)) + own);
    if (!light) glow(g, x, y, size * (isGold ? 5.2 : 3.6), isGold ? lamp : [190, 210, 255], (0.08 + 0.36 * lit) * (0.7 + 0.3 * twinkle));
    const shown = isGold ? goldInk : ink;
    g.globalAlpha = 0.45 + 0.55 * lit;
    oval(g, shown, x, y, size * (0.34 + 0.32 * lit));
    spark(g, x, y, size * (0.8 + lit * (1.2 + 0.6 * twinkle)), shown, 0.86);
    g.globalAlpha = 1;
  };
  /** The line along `points`, from the share `from` of its stars to the share `to`. It goes from star to star, and takes a breath at each. */
  const joined = (points: readonly Point[]) => {
    const long: number[] = [0];
    points.slice(1).forEach(([x, y], i) => long.push(long[i] + Math.hypot(x - points[i][0], y - points[i][1])));
    const stops = long.filter((_, i) => points[i][2]);
    const reach = (share: number) => {
      const step = Math.min(Math.max(share, 0), 1) * (stops.length - 1);
      const i = Math.min(Math.floor(step), stops.length - 2);
      return stops[i] + (stops[i + 1] - stops[i]) * smooth(step - i);
    };
    /** Where the line is after that length. */
    const placeAt = (length: number) => {
      const i = Math.max(1, long.findIndex((far) => far >= length));
      const u = (length - long[i - 1]) / (long[i] - long[i - 1] || 1);
      return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * u, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * u] as const;
    };
    return (g: Pen, from: number, to: number) => {
      const [start, end] = [reach(from), reach(to)];
      if (end <= start) return;
      g.strokeStyle = thread;
      g.lineWidth = 1.2;
      g.lineCap = "round";
      g.beginPath();
      points.slice(1).forEach((point, i) => {
        // A little room is left round each star, as on a chart.
        const [a, b] = [Math.max(start, long[i] + points[i][2] * 1.5), Math.min(end, long[i + 1] - point[2] * 1.5)];
        if (b <= a) return;
        g.moveTo(...placeAt(a));
        g.lineTo(...placeAt(b));
      });
      g.stroke();
      if (to < 1) {
        const [x, y] = placeAt(end);
        g.globalAlpha = smooth(to / 0.05) * (1 - smooth((to - 0.94) / 0.06));
        if (!light) glow(g, x, y, 9, [220, 230, 255], 0.5);
        oval(g, ink, x, y, 1.5);
        g.globalAlpha = 1;
      }
    };
  };
  /** Those that have nothing to do with it. */
  const others = (g: Pen, places: readonly (readonly [x: number, y: number])[], t: number) => {
    for (const [i, [x, y]] of places.entries()) {
      const twinkle = 0.5 + 0.5 * Math.sin((t / 60) * TAU * (7 + (i % 6)) + i * 1.9);
      g.globalAlpha = (light ? 0.35 : 0.3) + 0.4 * twinkle;
      oval(g, ink, x, y, 0.7 + (i % 3) * 0.25);
    }
    g.globalAlpha = 1;
  };
  return { star, joined, others };
}
