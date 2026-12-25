import type { Air, Costume, Strip } from "./costume";
import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "./look";
import { at, fill, line, standAt } from "./pen";

/**
 * Where something that reaches `half` to each side has its middle in a strip, so that the strip's edges never cut it: it sways only as far as there
 * is room, and is drawn smaller only where it would not fit at all. `along` is where in the strip it belongs, from 0 to 1.
 */
export function fitIn({ from, to }: Strip, half: number, sway: number, along = 0.5) {
  const room = (to - from) / 2;
  const size = Math.min(1, room / half);
  const free = room - half * size;
  const sways = Math.min(sway, free);
  return { x: from + room + (along * 2 - 1) * (free - sways), sway: sways, size };
}

/**
 * One that drifts: how far it reaches to each side however it turns, its light included, how far it sways, and itself, round 0, 0. `turn` goes from 0 to 1 in a
 * period. One that `rises` goes up where the others come down.
 */
export type Drifter = { half: number; sway: number; rises?: true; draw: (g: Pen, turn: number) => void };
/** How many drift in the margins, the rounds of the period they take, how often they sway in one, and whether they go up or down. `size`, from 0 to 1, tells them apart. */
export type Adrift = { count: number; rounds: number; waves: number; rises: boolean; one: (index: number, size: number) => Drifter };

/** The way on which one fades where it may not go on to the window's edge. */
const VANISHES = 30;
/** Lets them drift down both margins, or up, half as many beside an article that is being read. */
export const inMargins =
  (period: number, { count, rounds, waves, rises, one }: Adrift): Costume["air"] =>
  (g, t, { h, ends, margins, reading }: Air) => {
    const r = seeded(9);
    const turn = t / period;
    const shown = reading ? count / 2 : count;
    for (let i = 0; i < shown; i++) {
      const margin = margins[i % 2];
      const [along, v, size] = [r(), r(), r()];
      if (!margin) continue;
      const { half, sway, draw, rises: goesUp = rises } = one(i, size);
      const place = fitIn(margin, half, sway, along);
      // Each has a stretch of the margin's height to itself: where there is no room to sway, two would hang in one another.
      const from = (Math.floor(i / 2) + v * 0.6) / (shown / 2);
      const way = ((from + turn * (rounds + (i % 2))) % 1) * 1.08 - 0.04;
      const y = (goesUp ? 1 - way : way) * h;
      if (y > ends) continue;
      g.globalAlpha = ends < h ? smooth((ends - y) / VANISHES) : 1;
      standAt(g, place.x + Math.sin(turn * TAU * waves + i) * place.sway, y, place.size, () => draw(g, turn));
      g.globalAlpha = 1;
    }
  };

/** What drifts in a page's margins. All of it is large enough to be known for what it is: a smaller one looks like dirt on the page. */
export function adrift({ light }: Look) {
  const hair = light ? "rgb(126,140,170)" : "rgb(178,190,216)";
  /** A dandelion's seed under its parachute, 15 high at size 1, rocking as it goes. */
  const dandelionSeed =
    (sway: number): Adrift["one"] =>
    (index, size) => {
      const s = 0.8 + size * 0.4;
      return {
        half: 8 * s,
        sway,
        draw: (g, turn) =>
          at(g, 0, 0, Math.sin(turn * TAU * 3 + index) * 0.4, s, () => {
            fill(g, light ? "rgba(150,170,210,.3)" : "rgba(190,206,240,.2)", "M0 1L-6.4-4.2Q0-10.6 6.4-4.2Z");
            line(g, hair, 0.7, "M0 6L0 1M0 1L-6.4-4.2M0 1L-3.6-6.6M0 1L0-7.4M0 1L3.6-6.6M0 1L6.4-4.2");
            line(g, light ? "rgb(150,100,52)" : "rgb(222,176,112)", 2, "M0 6L0 8.2");
          }),
      };
    };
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
