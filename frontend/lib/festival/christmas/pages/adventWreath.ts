import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, seeded, smooth, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line, stroke } from "../../pen";
import { mix } from "../../paint";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { FEW, quietSnow, type Fir } from "./quietSnow";

/** Where the stump and the mouse stand: both of them are whole in a page's large card. */
const [STUMP, MOUSE] = [46, 103];
/** One fir at the left, and nothing round the long match but the page. */
const WOOD: readonly Fir[] = [[STUMP - 72, 72, 0.85]];
/**
 * The foot of each candle on the wreath, from the first that is lit to the last, and where the mouse holds the match to
 * reach it. The one furthest away comes first, so that the match never lies across a flame.
 */
const CANDLES = [{ x: -19, y: -28, paws: [84, -22] }, { x: -7, y: -25, paws: [85, -23] }, { x: 7, y: -30.6, paws: [86, -25] }, { x: 19, y: -27, paws: [86, -26.2] }] as const;
const TALL = 19;
/** At second 0 of a page all four are burning: so far on is the minute then in which the mouse lights them. */
const BEGINS = 46;
/** Seconds of that minute at which each begins to burn, and from when on they go out, one after the other too. */
const LIT = [5, 17, 29, 41] as const;
const OUT = 55.4;
/** The match is longer than the mouse. It slides through its paws, and between two candles its head is up in the air. */
const MATCH = 64;
const RESTS = { head: [71, -71], paws: [85, -23] } as const;

/** One series: one candle after the other, and a mouse that sees it through. */
export const adventWreath: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { drift, trees, warm } = quietSnow(look);
  const { shed } = lamplight(look, [250, 196, 100]);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const dark = light ? "#2c3040" : "#20242f";
  const fur = ink(0.8, 0.66, [150, 132, 124]);
  const pink = ink(0.8, 0.66, [226, 158, 150]);

  const stump = (g: Pen) => {
    fill(g, ink(0.66, 0.44, [128, 92, 66]), "M-29 1C-24 -5 -25 -14 -24 -22H24C25 -14 24 -5 30 1Z");
    line(g, ink(0.5, 0.3, [96, 66, 48]), 0.6, "M-17 -2C-15 -8 -16 -12 -15.6 -16M-3 -1V-12M11 -3C10 -8 11 -12 10.6 -16");
    fill(g, ink(0.6, 0.6, [214, 170, 120]), "M-24 -22a24 7 0 1 0 48 0a24 7 0 1 0 -48 0");
  };
  /** Fir twigs in a ring, seen a little from above, with a few berries in them. */
  const wreath = (g: Pen) => {
    const q = seeded(12);
    for (let i = 0; i < 210; i++) {
      const [round, out] = [q() * TAU, 0.8 + q() * 0.34];
      const [x, y] = [Math.cos(round) * 23 * out, -25.4 + Math.sin(round) * 5 * out - q() * 3.4];
      const turn = round + 0.9 + q() * 0.8;
      stroke(g, ink(0.5 + q() * 0.4, 0.4 + q() * 0.4, light ? [38, 98, 72] : [96, 160, 128]), 1, x, y, x + Math.cos(turn) * 4.4, y + Math.sin(turn) * 2.6);
    }
    for (const [x, y] of [[-13, -21.6], [-10.6, -22.4], [1.6, -21.4], [14.6, -22.6]] as const) fill(g, ink(0.9, 0.8, [198, 58, 62]), `M${x - 1.4} ${y}a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0`);
  };
  const candle = (g: Pen, x: number, y: number) => {
    fill(g, ink(0.86, 0.66, [198, 58, 62]), `M${x - 3.2} ${y}V${y - TALL}H${x + 3.2}V${y}Q${x} ${y + 1.4} ${x - 3.2} ${y}Z`);
    fill(g, ink(0.6, 0.86, [226, 120, 112]), `M${x - 3.2} ${y - TALL}a3.2 .9 0 1 0 6.4 0a3.2 .9 0 1 0 -6.4 0`);
    line(g, dark, 0.7, `M${x} ${y - TALL}v-2.6`);
  };
  const flame = (g: Pen, x: number, y: number, h: number, sway: number) => at(g, x, y, sway, h / 10, () => {
    fill(g, light ? "#f0a04a" : "#f6b04e", "M0 0C-3.4 0 -3.4 -4 -1.4 -6.4Q0 -8 0 -10Q3.6 -6 3 -3C2.8 -1 1.6 0 0 0Z");
    fill(g, light ? "#fbe09a" : "#fff0c4", "M0 -.4C-1.6 -.4 -1.8 -2.6 0 -5.4C1.8 -2.6 1.6 -.4 0 -.4Z");
  });

  /** 46 high with its ears, and its face to the wreath. The paws and the match are drawn as time goes by. */
  const mouse = (g: Pen) => {
    line(g, pink, 1.6, "M9 -3C18 -1 23 -5 21 -11C19.6 -15 15.4 -13 17 -10");
    line(g, pink, 3, "M-7 -.6H-2M3 -.6H8");
    fill(g, fur, "M-9 -1C-13 -11 -9 -23 0 -25C9 -24 13 -12 10 -1Q0 .6 -9 -1Z");
    fill(g, ink(0.9, 0.7, [246, 236, 224]), "M-9.4 -3C-11.4 -11 -9 -18 -4 -22C1 -17 2 -8 -1 -2Q-6 -1.4 -9.4 -3Z");
    for (const [x, y, r] of [[-6, -42, 5], [7, -41.6, 5.8]] as const) {
      fill(g, fur, `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`);
      fill(g, pink, `M${x - r * 0.62} ${y + 0.6}a${r * 0.62} ${r * 0.62} 0 1 0 ${r * 1.24} 0a${r * 0.62} ${r * 0.62} 0 1 0 ${-r * 1.24} 0`);
    }
    fill(g, fur, "M9 -32C9 -25.6 3.6 -23 -2 -23.4C-7 -23.8 -10.4 -26 -14 -28.4C-14.6 -29.4 -13.6 -30.4 -12.4 -30.8C-9.6 -38 -5 -40.6 0 -40.4C5.6 -40.2 9 -37 9 -32Z");
    fill(g, pink, "M-15.4 -29.4a1.7 1.5 0 1 0 3.4 0a1.7 1.5 0 1 0 -3.4 0");
    fill(g, "rgba(224,110,100,.36)", "M-1.4 -28.4a2 1.6 0 1 0 4 0a2 1.6 0 1 0 -4 0");
    line(g, dark, 0.6, "M-11 -27Q-9 -25.8 -7 -26.8");
    line(g, ink(0.86, 0.76, [78, 122, 168]), 3.4, "M-6.4 -22.6Q1 -20.4 7.6 -23M5.4 -22Q9.4 -18 8 -13.4");
  };
  /** Where the head of the match is, and the paws: at the next candle for a moment, and otherwise at rest. */
  const matchAt = (t: number) => {
    const next = LIT.findIndex((when) => t < when + 4.6);
    if (next < 0) return RESTS;
    const { x, y, paws } = CANDLES[next];
    const near = smooth((t - LIT[next] + 3.4) / 3.2) * (1 - smooth((t - LIT[next] - 1) / 3.2));
    return { head: mix(RESTS.head, [STUMP + x + 1, y - TALL - 3], near), paws: mix(RESTS.paws, paws, near) };
  };

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD, FEW);
        at(g, STUMP, 0, 0, 1, () => {
          stump(g);
          candle(g, CANDLES[2].x, CANDLES[2].y);
          wreath(g);
          for (const { x, y } of [CANDLES[3], CANDLES[0], CANDLES[1]]) candle(g, x, y);
        });
        at(g, MOUSE, 0, 0, 1, () => mouse(g));
        for (const [x, w, h] of [[STUMP - 28, 26, 6], [STUMP + 28, 18, 4], [MOUSE + 16, 22, 4.4]] as const) drift(g, x, w, h);
      },
      moves: (g, second) => {
        const t = (second + BEGINS) % PICTURE_LOOP;
        const burns = CANDLES.map((_, i) => smooth((t - LIT[i]) / 1.4) * (1 - smooth((t - OUT - i * 0.6) / 1.8)));
        const matchBurns = smooth(t / 1.4) * (1 - smooth((t - LIT[3] - 3.4) / 1.6));
        const all = burns.reduce((sum, one) => sum + one, 0) / burns.length;
        const { head: [hx, hy], paws: [px, py] } = matchAt(t);
        if (!light) {
          haze(g, STUMP, 1, 70, 5, 0, `rgb(${warm})`, 0.06 + 0.34 * all);
          glow(g, STUMP, -46, 47, warm, 0.08 + 0.2 * all);
        }
        /** No flame stands still: each leans to and fro, and is a little taller or lower. */
        const often = (times: number, late: number) => Math.sin((t / PICTURE_LOOP) * TAU * times + late);
        const sway = (late: number) => 0.13 * often(23, late) + 0.07 * often(41, late * 2);
        CANDLES.forEach(({ x, y }, i) => {
          if (burns[i] <= 0) return;
          shed(g, STUMP + x, y - TALL - 6, 13, 0.4 * burns[i], burns[i]);
          flame(g, STUMP + x, y - TALL - 1.4, (10 + 1.2 * often(31, i * 2)) * burns[i], sway(i * 2));
        });
        const far = Math.hypot(px - hx, py - hy);
        const [ax, ay] = [(px - hx) / far, (py - hy) / far];
        stroke(g, ink(0.8, 0.8, [206, 164, 110]), 1.9, hx, hy, hx + ax * MATCH, hy + ay * MATCH);
        stroke(g, ink(0.9, 0.7, [110, 50, 46]), 3, hx, hy, hx + ax * 2.4, hy + ay * 2.4);
        if (matchBurns > 0) {
          shed(g, hx, hy - 3, 13, 0.4 * matchBurns, matchBurns);
          flame(g, hx, hy + 0.6, 7 * matchBurns, sway(5));
        }
        line(g, fur, 3.6, `M${MOUSE - 5} -18Q${px + 7} -14 ${px + 0.6} ${py + 1}`);
        fill(g, pink, `M${px - 2} ${py + 0.4}a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0`);
        eyes(g, [[MOUSE - 8.4, -32.6], [MOUSE - 2, -33]], 1.35, blinks(t, 13), dark);
      },
    },
  };
};
