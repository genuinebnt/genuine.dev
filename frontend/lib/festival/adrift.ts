import type { Costume } from "./costume";
import { TAU, seeded, type Look, type Pen, type Rgb } from "./look";
import { at, fill, line, standAt } from "./pen";

/** How many drift in the margins, the rounds of the period they take, and whether they go up or down. */
export type Adrift = { count: number; rounds: number; rises: boolean; draw: (g: Pen, x: number, y: number, index: number, size: number, turn: number) => void };

/** A margin narrower than this, as on a phone, has everything smaller and in its middle, so the cards and the screen's edge do not cut it. */
const ROOMY = 28;
const SMALLEST = 0.75;
/** Lets them drift down both margins, or up, half as many beside an article that is being read. */
export const inMargins =
  (period: number, { count, rounds, rises, draw }: Adrift): Costume["air"] =>
  (g, t, { w, h, left, right, reading }) => {
    const r = seeded(9);
    const turn = t / period;
    for (let i = 0; i < (reading ? count / 2 : count); i++) {
      const margin = i % 2 ? right : left;
      const [u, v, size] = [r(), r(), r()];
      if (margin < 14) continue;
      const inner = margin < ROOMY ? margin / 2 : 9 + u * Math.min(25, margin - 18);
      const way = ((v + turn * (rounds + (i % 2))) % 1) * 1.08 - 0.04;
      standAt(g, i % 2 ? w - inner : inner, (rises ? 1 - way : way) * h, Math.min(1, Math.max(SMALLEST, margin / ROOMY)), () => draw(g, 0, 0, i, size, turn));
    }
  };

/** What drifts in a page's margins. All of it is large enough to be known for what it is: a smaller one looks like dirt on the page. */
export function adrift({ light }: Look) {
  const hair = light ? "rgb(126,140,170)" : "rgb(178,190,216)";
  /** A dandelion's seed under its parachute, 15 high. */
  const dandelionSeed = (g: Pen, x: number, y: number, size: number, turn: number) =>
    at(g, x, y, turn, size, () => {
      fill(g, light ? "rgba(150,170,210,.3)" : "rgba(190,206,240,.2)", "M0 1L-6.4-4.2Q0-10.6 6.4-4.2Z");
      line(g, hair, 0.7, "M0 6L0 1M0 1L-6.4-4.2M0 1L-3.6-6.6M0 1L0-7.4M0 1L3.6-6.6M0 1L6.4-4.2");
      line(g, light ? "rgb(150,100,52)" : "rgb(222,176,112)", 2, "M0 6L0 8.2");
    });
  /** A glint with four points, `r` to each. */
  const glint = (g: Pen, x: number, y: number, r: number, colour: Rgb, alpha: number) =>
    at(g, x, y, 0, r, () => fill(g, `rgba(${colour},${alpha})`, "M0-1Q.12-.12 1 0Q.12 .12 0 1Q-.12 .12-1 0Q-.12-.12 0-1Z"));
  /** A ring of light, open at one side. */
  const ring = (g: Pen, x: number, y: number, r: number, colour: Rgb, alpha: number, turn: number) => {
    g.strokeStyle = `rgba(${colour},${alpha})`;
    g.lineWidth = 1.4;
    g.lineCap = "round";
    g.beginPath();
    g.arc(x, y, r, turn, turn + TAU * 0.8);
    g.stroke();
  };
  return { dandelionSeed, glint, ring };
}
