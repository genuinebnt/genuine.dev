import { DAY_MS } from "../dates";
import { TAU, type Pen } from "./look";

/** A new moon, and the days from one to the next. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MONTH = 29.530588;
/** The phase the moon outside has at `now`, right within half a day: from 0, new, to 1, full, and on to 2. */
export function phaseOn(now: Date): number {
  const months = (now.getTime() - NEW_MOON) / DAY_MS / MONTH;
  return (months - Math.floor(months)) * 2;
}

/** The moon at a phase: 0 is new, 1 full and 2 new again. */
export const phase = (g: Pen, x: number, y: number, R: number, p: number, lit: string, dark: string) => {
  g.fillStyle = dark;
  g.beginPath();
  g.arc(x, y, R, 0, TAU);
  g.fill();
  const f = p <= 1 ? p : 2 - p,
    s = p <= 1 ? 1 : -1,
    w = R * (1 - 2 * f);
  g.fillStyle = lit;
  g.beginPath();
  g.arc(x, y, R, -Math.PI / 2, Math.PI / 2, s < 0);
  g.ellipse(x, y, Math.abs(w), R, 0, Math.PI / 2, -Math.PI / 2, w > 0 === s > 0);
  g.fill();
};
