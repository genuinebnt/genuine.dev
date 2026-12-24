import { DAY_MS } from "./dates";

/** From one new moon to the next, on average: the real one is at most about half a day off, which a small drawing does not show. */
const LUNAR_MONTH_MS = 29.530588853 * DAY_MS;
const A_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** A month is drawn in this many steps, about one a night, so that the server and the browser draw the same moon. */
const NIGHTS = 30;

/** How far the moon is through its month at `now`: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function moonAge(now: number): number {
  const months = (now - A_NEW_MOON) / LUNAR_MONTH_MS;
  return (Math.round((months - Math.floor(months)) * NIGHTS) % NIGHTS) / NIGHTS;
}

/** The lit part of a moon of that age, as a path in a 16 by 16 box: the outer half, then the edge of the shadow back up. */
export function moonPath(age: number): string {
  // A new moon keeps its thinnest sliver, or the button would hold nothing.
  const lit = Math.min(Math.max(age, 0.012), 0.988);
  const edge = 6 * Math.cos(2 * Math.PI * lit);
  const waxing = lit < 0.5;
  const back = waxing === edge > 0 ? 0 : 1;
  return `M8 2A6 6 0 0 ${waxing ? 1 : 0} 8 14A${Math.abs(edge).toFixed(2)} 6 0 0 ${back} 8 2Z`;
}

/** Tonight's moon, for wherever it is shown now. */
export const tonightsMoon = (): string => moonPath(moonAge(Date.now()));
